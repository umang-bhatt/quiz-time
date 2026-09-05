const QUIZ_DURATION = 30;

const state = {
  questions: [],
  currentQuestionIndex: 0,
  selectedOptionIndex: null,
  correctAnswers: 0,
  wrongAnswers: 0,
  unansweredAnswers: 0,
  timerId: null,
  timeLeft: QUIZ_DURATION,
  hasAnswered: false,
  isChecking: false,
  activeQuestionToken: 0,
  soundEnabled: true,
};

const ui = {
  introScreen: document.getElementById("intro-screen"),
  quizScreen: document.getElementById("quiz-screen"),
  resultsScreen: document.getElementById("results-screen"),
  questionShell: document.getElementById("question-shell"),
  globalError: document.getElementById("global-error"),
  validationNote: document.getElementById("validation-note"),
  startBtn: document.getElementById("start-btn"),
  checkBtn: document.getElementById("check-btn"),
  restartBtn: document.getElementById("restart-btn"),
  soundToggle: document.getElementById("sound-toggle"),
  questionCounter: document.getElementById("question-counter"),
  quizProgress: document.getElementById("quiz-progress"),
  timerPill: document.getElementById("timer-pill"),
  timerProgress: document.getElementById("timer-progress"),
  questionText: document.getElementById("question-text"),
  optionsContainer: document.getElementById("options-container"),
  feedbackArea: document.getElementById("feedback-area"),
  feedbackMessage: document.getElementById("feedback-message"),
  feedbackDetail: document.getElementById("feedback-detail"),
  explanationText: document.getElementById("explanation-text"),
  resultScore: document.getElementById("result-score"),
  resultPercent: document.getElementById("result-percent"),
  resultMessage: document.getElementById("result-message"),
  statCorrect: document.getElementById("stat-correct"),
  statWrong: document.getElementById("stat-wrong"),
  statUnanswered: document.getElementById("stat-unanswered"),
  statTotal: document.getElementById("stat-total"),
  confettiLayer: document.getElementById("confetti-layer"),
};

function setScreen(screenName) {
  const all = [ui.introScreen, ui.quizScreen, ui.resultsScreen];
  all.forEach((screen) => {
    screen.classList.remove("active");
    screen.setAttribute("aria-hidden", "true");
  });

  if (screenName === "intro") {
    ui.introScreen.classList.add("active");
    ui.introScreen.setAttribute("aria-hidden", "false");
  } else if (screenName === "quiz") {
    ui.quizScreen.classList.add("active");
    ui.quizScreen.setAttribute("aria-hidden", "false");
  } else {
    ui.resultsScreen.classList.add("active");
    ui.resultsScreen.setAttribute("aria-hidden", "false");
  }
}

async function loadQuestions() {
  hideGlobalError();
  ui.startBtn.disabled = true;

  try {
    const response = await fetch("questions.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Question file could not be loaded.");
    }

    const rawQuestions = await response.json();
    if (!Array.isArray(rawQuestions)) {
      throw new Error("Question data format is invalid.");
    }

    const validQuestions = [];
    let invalidCount = 0;

    rawQuestions.forEach((item) => {
      if (isValidQuestion(item)) {
        validQuestions.push(item);
      } else {
        invalidCount += 1;
      }
    });

    if (rawQuestions.length === 0) {
      throw new Error("The question list is empty.");
    }

    if (validQuestions.length === 0) {
      throw new Error("No valid questions found. Check question format.");
    }

    state.questions = validQuestions;
    ui.startBtn.disabled = false;

    if (invalidCount > 0) {
      ui.validationNote.textContent = `${invalidCount} invalid question(s) were skipped.`;
      ui.validationNote.classList.remove("hidden");
    } else {
      ui.validationNote.classList.add("hidden");
    }
  } catch (error) {
    state.questions = [];
    showGlobalError(
      error.message === "The question list is empty."
        ? "No questions available right now. Please add questions and try again."
        : "Unable to load quiz questions. Please try again."
    );
    ui.startBtn.disabled = true;
    console.error(error);
  }
}

function isValidQuestion(question) {
  if (!question || typeof question !== "object") {
    return false;
  }
  if (typeof question.question !== "string" || question.question.trim().length === 0) {
    return false;
  }
  if (!Array.isArray(question.options) || question.options.length !== 4) {
    return false;
  }
  if (!question.options.every((opt) => typeof opt === "string" && opt.trim().length > 0)) {
    return false;
  }
  if (!Number.isInteger(question.correctAnswer) || question.correctAnswer < 0 || question.correctAnswer > 3) {
    return false;
  }
  return true;
}

function startQuiz() {
  if (!state.questions.length) {
    showGlobalError("Unable to load quiz questions. Please try again.");
    return;
  }

  state.currentQuestionIndex = 0;
  state.correctAnswers = 0;
  state.wrongAnswers = 0;
  state.unansweredAnswers = 0;
  state.selectedOptionIndex = null;
  state.hasAnswered = false;
  state.isChecking = false;
  state.activeQuestionToken += 1;

  setScreen("quiz");
  loadQuestion();
}

function loadQuestion() {
  const question = state.questions[state.currentQuestionIndex];
  if (!question) {
    showResults();
    return;
  }

  state.selectedOptionIndex = null;
  state.hasAnswered = false;
  state.isChecking = false;
  state.timeLeft = QUIZ_DURATION;
  state.activeQuestionToken += 1;

  ui.questionCounter.textContent = `Question ${state.currentQuestionIndex + 1} / ${state.questions.length}`;
  ui.questionText.textContent = question.question;
  ui.questionShell.classList.remove("question-swap");
  void ui.questionShell.offsetWidth;
  ui.questionShell.classList.add("question-swap");

  ui.optionsContainer.innerHTML = "";
  const labels = ["A", "B", "C", "D"];

  question.options.forEach((optionText, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    btn.setAttribute("role", "listitem");
    btn.setAttribute("aria-label", `Option ${index + 1}: ${optionText}`);
    btn.dataset.optionIndex = String(index);
    btn.innerHTML = `<strong>${labels[index]}.</strong> ${escapeHtml(optionText)}`;
    btn.addEventListener("click", () => selectOption(index));
    ui.optionsContainer.appendChild(btn);
  });

  ui.feedbackMessage.textContent = "";
  ui.feedbackDetail.textContent = "";
  ui.explanationText.textContent = "";
  ui.explanationText.classList.add("hidden");

  ui.checkBtn.disabled = true;
  ui.checkBtn.textContent = "Check Answer";
  ui.checkBtn.dataset.mode = "check";

  updateProgress();
  updateTimerUI();
  startTimer(state.activeQuestionToken);
}

function selectOption(index) {
  if (state.hasAnswered) {
    return;
  }

  state.selectedOptionIndex = index;
  const optionButtons = getOptionButtons();

  optionButtons.forEach((button, buttonIndex) => {
    button.classList.toggle("selected", buttonIndex === index);
  });

  ui.checkBtn.disabled = false;
}

function checkAnswer() {
  if (state.hasAnswered || state.isChecking || state.selectedOptionIndex === null) {
    return;
  }

  const question = state.questions[state.currentQuestionIndex];
  state.isChecking = true;
  state.hasAnswered = true;
  ui.checkBtn.disabled = true;
  stopTimer();

  lockOptionButtons();

  const selectedIndex = state.selectedOptionIndex;
  const isCorrect = selectedIndex === question.correctAnswer;

  if (isCorrect) {
    handleCorrectAnswer(question);
  } else {
    handleWrongAnswer(question);
  }

  maybeShowExplanation(question);
  ui.checkBtn.disabled = false;
  ui.checkBtn.textContent = "Next Question ->";
  ui.checkBtn.dataset.mode = "next";
  state.isChecking = false;
}

function handleCorrectAnswer(question) {
  state.correctAnswers += 1;

  const optionButtons = getOptionButtons();
  optionButtons[state.selectedOptionIndex].classList.add("correct");

  ui.feedbackMessage.textContent = "🎉 Correct Answer!";
  ui.feedbackDetail.textContent = "Great choice. You nailed this one.";

  launchConfetti();
  playSuccessSound();
}

function handleWrongAnswer(question) {
  state.wrongAnswers += 1;

  const optionButtons = getOptionButtons();
  optionButtons[state.selectedOptionIndex].classList.add("wrong");
  optionButtons[question.correctAnswer].classList.add("correct");

  ui.feedbackMessage.textContent = "❌ Not quite!";
  ui.feedbackDetail.textContent = `The correct answer is: ${question.options[question.correctAnswer]}`;
}

function handleTimeUp(token) {
  if (state.hasAnswered || token !== state.activeQuestionToken) {
    return;
  }

  state.hasAnswered = true;
  state.unansweredAnswers += 1;
  stopTimer();
  lockOptionButtons();

  const question = state.questions[state.currentQuestionIndex];
  const optionButtons = getOptionButtons();
  optionButtons[question.correctAnswer].classList.add("correct");

  ui.feedbackMessage.textContent = "⏰ Time's Up!";
  ui.feedbackDetail.textContent = "You did not answer this question in time.";

  maybeShowExplanation(question);

  ui.checkBtn.disabled = false;
  ui.checkBtn.textContent = "Next Question ->";
  ui.checkBtn.dataset.mode = "next";
}

function maybeShowExplanation(question) {
  if (typeof question.explanation === "string" && question.explanation.trim().length > 0) {
    ui.explanationText.textContent = question.explanation;
    ui.explanationText.classList.remove("hidden");
  } else {
    ui.explanationText.textContent = "";
    ui.explanationText.classList.add("hidden");
  }
}

function nextQuestion() {
  if (!state.hasAnswered) {
    return;
  }

  state.currentQuestionIndex += 1;
  if (state.currentQuestionIndex >= state.questions.length) {
    showResults();
    return;
  }

  loadQuestion();
}

function showResults() {
  stopTimer();
  setScreen("results");

  const total = state.questions.length;
  const percent = Math.round((state.correctAnswers / total) * 100);

  ui.resultScore.textContent = `${state.correctAnswers} / ${total}`;
  ui.resultPercent.textContent = `${percent}%`;
  ui.statCorrect.textContent = String(state.correctAnswers);
  ui.statWrong.textContent = String(state.wrongAnswers);
  ui.statUnanswered.textContent = String(state.unansweredAnswers);
  ui.statTotal.textContent = String(total);
  ui.resultMessage.textContent = getPerformanceMessage(percent);

  launchConfetti(45);
}

function getPerformanceMessage(percent) {
  if (percent >= 90) {
    return "🏆 Excellent!";
  }
  if (percent >= 70) {
    return "🎉 Great Job!";
  }
  if (percent >= 50) {
    return "👍 Good Effort!";
  }
  return "💪 Keep Practicing!";
}

function restartQuiz() {
  stopTimer();
  state.currentQuestionIndex = 0;
  state.correctAnswers = 0;
  state.wrongAnswers = 0;
  state.unansweredAnswers = 0;
  state.selectedOptionIndex = null;
  state.hasAnswered = false;
  state.isChecking = false;
  state.activeQuestionToken += 1;

  setScreen("quiz");
  loadQuestion();
}

function startTimer(token) {
  stopTimer();
  state.timeLeft = QUIZ_DURATION;
  updateTimerUI();

  state.timerId = window.setInterval(() => {
    if (token !== state.activeQuestionToken || state.hasAnswered) {
      stopTimer();
      return;
    }

    state.timeLeft -= 1;
    updateTimerUI();

    if (state.timeLeft <= 0) {
      handleTimeUp(token);
    }
  }, 1000);
}

function stopTimer() {
  if (state.timerId !== null) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function updateProgress() {
  const total = state.questions.length;
  const current = state.currentQuestionIndex + 1;
  const progressPercent = total ? (current / total) * 100 : 0;
  ui.quizProgress.style.width = `${progressPercent}%`;
}

function updateTimerUI() {
  ui.timerPill.textContent = `Time Left: ${state.timeLeft}s`;

  const timerPercent = Math.max(0, (state.timeLeft / QUIZ_DURATION) * 100);
  ui.timerProgress.style.width = `${timerPercent}%`;

  ui.timerPill.classList.remove("warning", "critical");
  ui.timerProgress.classList.remove("warning", "critical");

  if (state.timeLeft <= 5) {
    ui.timerPill.classList.add("critical");
    ui.timerProgress.classList.add("critical");
  } else if (state.timeLeft <= 10) {
    ui.timerPill.classList.add("warning");
    ui.timerProgress.classList.add("warning");
  }
}

function getOptionButtons() {
  return Array.from(ui.optionsContainer.querySelectorAll(".option-btn"));
}

function lockOptionButtons() {
  getOptionButtons().forEach((button) => {
    button.disabled = true;
  });
}

function showGlobalError(message) {
  ui.globalError.textContent = message;
  ui.globalError.classList.remove("hidden");
}

function hideGlobalError() {
  ui.globalError.classList.add("hidden");
  ui.globalError.textContent = "";
}

function launchConfetti(count = 26) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    return;
  }

  const colors = ["#2a9d8f", "#f4a300", "#88d66c", "#0f897c", "#f25f5c"];

  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = `${Math.random() * 220}ms`;
    piece.style.transform = `translateY(-20px) rotate(${Math.random() * 220}deg)`;
    ui.confettiLayer.appendChild(piece);

    window.setTimeout(() => {
      piece.remove();
    }, 1200);
  }
}

function playSuccessSound() {
  if (!state.soundEnabled) {
    return;
  }

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }

    const audioContext = new AudioContextClass();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(610, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(760, audioContext.currentTime + 0.12);

    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, audioContext.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.16);

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.17);

    oscillator.onended = () => {
      audioContext.close().catch(() => {});
    };
  } catch (error) {
    console.warn("Audio feedback unavailable", error);
  }
}

function onPrimaryAction() {
  const mode = ui.checkBtn.dataset.mode;

  if (mode === "next") {
    nextQuestion();
    return;
  }

  checkAnswer();
}

function handleKeyboardControls(event) {
  if (!ui.quizScreen.classList.contains("active")) {
    return;
  }

  const key = event.key;

  if (["1", "2", "3", "4"].includes(key) && !state.hasAnswered) {
    const index = Number(key) - 1;
    selectOption(index);
    event.preventDefault();
  }

  if (key === "Enter") {
    if (ui.checkBtn.dataset.mode === "check" && !ui.checkBtn.disabled) {
      checkAnswer();
      event.preventDefault();
    } else if (ui.checkBtn.dataset.mode === "next") {
      nextQuestion();
      event.preventDefault();
    }
  }
}

function toggleSound() {
  state.soundEnabled = !state.soundEnabled;
  ui.soundToggle.textContent = `Sound: ${state.soundEnabled ? "On" : "Off"}`;
  ui.soundToggle.setAttribute("aria-pressed", String(state.soundEnabled));
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

ui.startBtn.addEventListener("click", startQuiz);
ui.checkBtn.addEventListener("click", onPrimaryAction);
ui.restartBtn.addEventListener("click", restartQuiz);
ui.soundToggle.addEventListener("click", toggleSound);
document.addEventListener("keydown", handleKeyboardControls);

loadQuestions();
