const DEFAULT_QUIZ_DURATION = 30;

const state = {
  questions: [],
  rounds: [],
  bonusRound: null,
  bonusRoundItems: [],
  bonusItemIndex: 0,
  currentQuestionIndex: 0,
  selectedOptionIndex: null,
  correctAnswers: 0,
  wrongAnswers: 0,
  unansweredAnswers: 0,
  timerId: null,
  timeLeft: DEFAULT_QUIZ_DURATION,
  timerExpired: false,
  hasAnswered: false,
  isChecking: false,
  activeQuestionToken: 0,
  pendingQuestionIndex: null,
  transitionQuestionIndex: null,
};

const ui = {
  introScreen: document.getElementById("intro-screen"),
  quizScreen: document.getElementById("quiz-screen"),
  resultsScreen: document.getElementById("results-screen"),
  quizTitle: document.getElementById("quiz-title"),
  quizSubtitle: document.getElementById("quiz-subtitle"),
  questionShell: document.getElementById("question-shell"),
  roundTransition: document.getElementById("round-transition"),
  roundTransitionTitle: document.getElementById("round-transition-title"),
  roundTransitionText: document.getElementById("round-transition-text"),
  continueRoundBtn: document.getElementById("continue-round-btn"),
  globalError: document.getElementById("global-error"),
  validationNote: document.getElementById("validation-note"),
  startBtn: document.getElementById("start-btn"),
  checkBtn: document.getElementById("check-btn"),
  questionCounter: document.getElementById("question-counter"),
  quizProgress: document.getElementById("quiz-progress"),
  roundOptions: document.getElementById("round-options"),
  resultsRoundOptions: document.getElementById("results-round-options"),
  timerShell: document.getElementById("timer-shell"),
  timerCenter: document.getElementById("timer-center"),
  timerLeftFill: document.getElementById("timer-left-fill"),
  timerRightFill: document.getElementById("timer-right-fill"),
  timerProgress: document.getElementById("timer-progress"),
  questionText: document.getElementById("question-text"),
  questionTranslation: document.getElementById("question-translation"),
  optionsContainer: document.getElementById("options-container"),
  feedbackArea: document.getElementById("feedback-area"),
  feedbackMessage: document.getElementById("feedback-message"),
  feedbackDetail: document.getElementById("feedback-detail"),
  explanationText: document.getElementById("explanation-text"),
  bonusTitle: document.getElementById("bonus-title"),
  bonusSubtitle: document.getElementById("bonus-subtitle"),
  bonusImage: document.getElementById("bonus-image"),
  bonusCounter: document.getElementById("bonus-counter"),
  bonusItemTitle: document.getElementById("bonus-item-title"),
  bonusItemPrompt: document.getElementById("bonus-item-prompt"),
  bonusNextBtn: document.getElementById("bonus-next-btn"),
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

    const rawData = await response.json();
    const normalized = normalizeQuizData(rawData);

    if (normalized.questions.length === 0) {
      throw new Error("The question list is empty.");
    }

    state.questions = normalized.questions;
    state.rounds = normalized.rounds;
    state.bonusRound = normalized.bonusRound;
    state.bonusRoundItems = normalized.bonusRound?.items || [];
    document.title = normalized.quizTitle;
    ui.startBtn.disabled = false;
    renderRoundOptions();

    if (normalized.invalidCount > 0) {
      ui.validationNote.textContent = `${normalized.invalidCount} invalid question(s) were skipped.`;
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
  if (question.answerMode === "text") {
    return typeof question.correctAnswerText === "string" && question.correctAnswerText.trim().length > 0;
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

function normalizeQuizData(rawData) {
  if (Array.isArray(rawData)) {
    const validQuestions = [];
    let invalidCount = 0;

    rawData.forEach((item) => {
      if (isValidQuestion(item)) {
        validQuestions.push({
          ...item,
          roundId: item.roundId || "round-1",
          roundTitle: item.roundTitle || "Round 1",
          roundSubtitle: item.roundSubtitle || "Quiz",
        });
      } else {
        invalidCount += 1;
      }
    });

    return {
      quizTitle: "Quiz Master",
      questions: validQuestions,
      rounds: [],
      bonusRound: null,
      invalidCount,
    };
  }

  if (!rawData || typeof rawData !== "object") {
    throw new Error("Question data format is invalid.");
  }

  const rounds = Array.isArray(rawData.rounds) ? rawData.rounds : [];
  const flattenedQuestions = [];
  let invalidCount = 0;

  rounds.forEach((round, roundIndex) => {
    if (!round || typeof round !== "object" || !Array.isArray(round.questions)) {
      invalidCount += 1;
      return;
    }

    round.questions.forEach((question) => {
      if (isValidQuestion(question)) {
        flattenedQuestions.push({
          ...question,
          roundId: round.id || `round-${roundIndex + 1}`,
          roundTitle: round.title || `Round ${roundIndex + 1}`,
          roundSubtitle: round.subtitle || "Quiz",
        });
      } else {
        invalidCount += 1;
      }
    });
  });

  return {
    quizTitle: rawData.quizTitle || "Quiz Master",
    questions: flattenedQuestions,
    rounds,
    bonusRound: Array.isArray(rawData.bonusRound?.prompts) ? rawData.bonusRound : null,
    invalidCount,
  };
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
  state.timerExpired = false;
  state.hasAnswered = false;
  state.isChecking = false;
  state.pendingQuestionIndex = null;
  state.transitionQuestionIndex = null;
  state.bonusItemIndex = 0;
  state.activeQuestionToken += 1;

  setScreen("quiz");
  hideRoundTransition();
  loadQuestion();
}

function renderRoundOptions() {
  renderRoundOptionsInto(ui.roundOptions);
  renderRoundOptionsInto(ui.resultsRoundOptions);
}

function renderRoundOptionsInto(container) {
  if (!container) {
    return;
  }

  container.innerHTML = "";

  state.rounds.forEach((round, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "round-option";
    button.textContent = round.title || `Round ${index + 1}`;
    button.title = round.subtitle || round.title || `Round ${index + 1}`;
    button.addEventListener("click", () => jumpToRound(round.id));
    container.appendChild(button);
  });

  if (state.bonusRound) {
    const bonusButton = document.createElement("button");
    bonusButton.type = "button";
    bonusButton.className = "round-option";
    bonusButton.textContent = state.bonusRound.title || "3rd Round";
    bonusButton.title = state.bonusRound.subtitle || state.bonusRound.title || "3rd Round";
    bonusButton.addEventListener("click", () => jumpToRound(state.bonusRound.id || "round-3"));
    container.appendChild(bonusButton);
  }
}

function jumpToRound(roundId) {
  if (state.bonusRound && roundId === (state.bonusRound.id || "round-3")) {
    showResults(0);
    return;
  }

  const startIndex = state.questions.findIndex((question) => question.roundId === roundId);
  if (startIndex === -1) {
    return;
  }

  stopTimer();
  state.currentQuestionIndex = startIndex;
  state.selectedOptionIndex = null;
  state.hasAnswered = false;
  state.isChecking = false;
  state.pendingQuestionIndex = null;
  state.transitionQuestionIndex = null;
  state.bonusItemIndex = 0;
  setScreen("quiz");
  hideRoundTransition();
  loadQuestion();
  updateRoundOptionsActiveState();
}

function loadQuestion() {
  const question = state.questions[state.currentQuestionIndex];
  if (!question) {
    showResults();
    return;
  }

  state.selectedOptionIndex = null;
  state.timerExpired = false;
  state.hasAnswered = false;
  state.isChecking = false;
  state.timeLeft = getQuestionDuration(question);
  state.activeQuestionToken += 1;

  ui.questionCounter.textContent = `Question ${state.currentQuestionIndex + 1} / ${state.questions.length}`;
  ui.quizTitle.textContent = getRoundLabel(question);
  ui.quizSubtitle.textContent = question.roundSubtitle || "";
  ui.quizSubtitle.classList.toggle("hidden", !question.roundSubtitle);
  ui.questionText.textContent = question.question;
  const shouldShowTranslation = isHindiText(question.translation);
  ui.questionTranslation.textContent = shouldShowTranslation ? question.translation : "";
  ui.questionTranslation.classList.toggle("hidden", !shouldShowTranslation);
  ui.questionShell.classList.remove("question-swap");
  void ui.questionShell.offsetWidth;
  ui.questionShell.classList.add("question-swap");

  ui.optionsContainer.innerHTML = "";
  if (isTextAnswerQuestion(question)) {
    renderTextAnswerKite(question);
  } else {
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
  }

  ui.feedbackMessage.textContent = "";
  ui.feedbackDetail.textContent = "";
  ui.explanationText.textContent = "";
  ui.explanationText.classList.add("hidden");

  ui.checkBtn.disabled = true;
  ui.checkBtn.textContent = "Check Answer";
  ui.checkBtn.dataset.mode = "check";
  ui.checkBtn.dataset.textReveal = isTextAnswerQuestion(question) ? "true" : "false";

  if (isTextAnswerQuestion(question)) {
    ui.checkBtn.disabled = false;
  }

  hideRoundTransition();
  updateProgress();
  updateTimerUI();
  updateRoundOptionsActiveState();
  startTimer(state.activeQuestionToken);
}

function updateRoundOptionsActiveState() {
  const currentQuestion = state.questions[state.currentQuestionIndex];
  const currentRoundId = ui.resultsScreen.classList.contains("active")
    ? (state.bonusRound?.id || "round-3")
    : (currentQuestion ? currentQuestion.roundId : null);

  [ui.roundOptions, ui.resultsRoundOptions].forEach((container) => {
    if (!container) {
      return;
    }

    Array.from(container.querySelectorAll(".round-option")).forEach((button, index) => {
      const allRounds = [...state.rounds, state.bonusRound].filter(Boolean);
      const round = allRounds[index];
      const roundId = round?.id || (index === allRounds.length - 1 ? "round-3" : null);
      const isActive = roundId === currentRoundId;
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-current", isActive ? "true" : "false");
    });
  });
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

function isTextAnswerQuestion(question) {
  return question.answerMode === "text";
}

function isHindiText(value) {
  return typeof value === "string" && /[\u0900-\u097F]/.test(value);
}

function renderTextAnswerKite(question) {
  const wrapper = document.createElement("div");
  wrapper.className = "text-answer-kite";

  const answer = document.createElement("span");
  answer.className = "text-answer-reveal hidden";
  answer.textContent = question.correctAnswerText;

  wrapper.appendChild(answer);
  ui.optionsContainer.appendChild(wrapper);
}

function checkAnswer() {
  if (state.hasAnswered || state.isChecking) {
    return;
  }

  const question = state.questions[state.currentQuestionIndex];
  const isTextQuestion = isTextAnswerQuestion(question);

  if (!isTextQuestion && state.selectedOptionIndex === null) {
    return;
  }

  state.isChecking = true;
  state.hasAnswered = true;
  ui.checkBtn.disabled = true;
  stopTimer();

  lockOptionButtons();

  if (isTextQuestion) {
    handleRevealAnswer(question);
  } else {
    const isCorrect = state.selectedOptionIndex === question.correctAnswer;

    if (isCorrect) {
      handleCorrectAnswer(question);
    } else {
      handleWrongAnswer(question);
    }
  }

  maybeShowExplanation(question);
  ui.checkBtn.disabled = false;
  ui.checkBtn.textContent = "Next Question ->";
  ui.checkBtn.dataset.mode = "next";
  state.isChecking = false;
}

function handleRevealAnswer(question) {
  ui.feedbackMessage.textContent = "";
  ui.feedbackDetail.textContent = "";

  const textAnswerKite = ui.optionsContainer.querySelector(".text-answer-kite");
  if (textAnswerKite) {
    const reveal = textAnswerKite.querySelector(".text-answer-reveal");
    if (reveal) {
      reveal.classList.remove("hidden");
    }
    textAnswerKite.classList.add("correct");
  }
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

  ui.feedbackMessage.textContent = "❌ Not quite!";
  ui.feedbackDetail.textContent = isTextAnswerQuestion(question)
    ? `The correct answer is: ${question.correctAnswerText}`
    : `The correct answer is: ${question.options[question.correctAnswer]}`;

  if (!isTextAnswerQuestion(question)) {
    const optionButtons = getOptionButtons();
    optionButtons[state.selectedOptionIndex].classList.add("wrong");
    optionButtons[question.correctAnswer].classList.add("correct");
  } else {
    const textAnswerKite = ui.optionsContainer.querySelector(".text-answer-kite");
    if (textAnswerKite) {
      textAnswerKite.classList.add("wrong");
    }
  }
}

function handleTimeUp(token) {
  if (state.hasAnswered || state.timerExpired || token !== state.activeQuestionToken) {
    return;
  }

  state.timerExpired = true;
  stopTimer();
  playTimeUpBuzzer();

  ui.feedbackMessage.textContent = "⏰ Time's Up!";
  ui.feedbackDetail.textContent = "Time's up, still you can select answer.";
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

  const nextIndex = state.currentQuestionIndex + 1;
  if (nextIndex >= state.questions.length) {
    showResults();
    return;
  }

  const currentQuestion = state.questions[state.currentQuestionIndex];
  const nextQuestion = state.questions[nextIndex];

  if (currentQuestion.roundId !== nextQuestion.roundId) {
    showRoundTransition(nextIndex);
    return;
  }

  state.currentQuestionIndex = nextIndex;
  loadQuestion();
}

function showResults(startIndex = 0) {
  stopTimer();
  hideRoundTransition();
  setScreen("results");
  state.bonusItemIndex = startIndex;
  updateRoundOptionsActiveState();
  renderBonusRoundItem();
}

function restartQuiz() {
  stopTimer();
  hideRoundTransition();
  state.currentQuestionIndex = 0;
  state.correctAnswers = 0;
  state.wrongAnswers = 0;
  state.unansweredAnswers = 0;
  state.selectedOptionIndex = null;
  state.timerExpired = false;
  state.hasAnswered = false;
  state.isChecking = false;
  state.pendingQuestionIndex = null;
  state.transitionQuestionIndex = null;
  state.bonusItemIndex = 0;
  state.activeQuestionToken += 1;

  setScreen("intro");
}

function showRoundTransition(nextQuestionIndex) {
  const nextQuestion = state.questions[nextQuestionIndex];
  state.pendingQuestionIndex = nextQuestionIndex;
  state.transitionQuestionIndex = nextQuestionIndex;
  ui.roundTransitionTitle.textContent = nextQuestion.roundTitle;
  ui.roundTransitionText.textContent = `${nextQuestion.roundSubtitle} is up next. Tap continue to begin the next round.`;
  ui.roundTransition.classList.remove("hidden");
  ui.checkBtn.disabled = true;
  ui.checkBtn.dataset.mode = "check";
  ui.checkBtn.textContent = "Check Answer";
}

function hideRoundTransition() {
  ui.roundTransition.classList.add("hidden");
  state.pendingQuestionIndex = null;
  state.transitionQuestionIndex = null;
}

function continueRound() {
  if (state.pendingQuestionIndex === null) {
    return;
  }

  state.currentQuestionIndex = state.pendingQuestionIndex;
  hideRoundTransition();
  loadQuestion();
}

function getRoundLabel(question) {
  if (!question.roundTitle) {
    return "Round 1";
  }

  return question.roundTitle;
}

function renderBonusRoundItem() {
  if (!state.bonusRound || !state.bonusRoundItems.length) {
    return;
  }

  const item = state.bonusRoundItems[state.bonusItemIndex];
  ui.bonusTitle.textContent = state.bonusRound.title || "3rd Round";
  ui.bonusSubtitle.textContent = state.bonusRound.subtitle || "";
  ui.bonusCounter.textContent = `Prompt ${state.bonusItemIndex + 1} / ${state.bonusRoundItems.length}`;
  ui.bonusItemTitle.textContent = item.title || "Prasang";
  ui.bonusItemPrompt.textContent = item.prompt || "";
  ui.bonusImage.src = item.image || "";
  ui.bonusImage.alt = item.title || "Round 3 prompt illustration";
}

function nextBonusItem() {
  if (!state.bonusRoundItems.length) {
    restartQuiz();
    return;
  }

  state.bonusItemIndex += 1;
  if (state.bonusItemIndex >= state.bonusRoundItems.length) {
    restartQuiz();
    return;
  }

  renderBonusRoundItem();
}

function startTimer(token) {
  stopTimer();
  const question = state.questions[state.currentQuestionIndex];
  state.timeLeft = getQuestionDuration(question);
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
  ui.timerCenter.textContent = String(state.timeLeft);

  const question = state.questions[state.currentQuestionIndex];
  const duration = getQuestionDuration(question);
  const timerPercent = Math.max(0, state.timeLeft / duration);
  const timerWidth = `${timerPercent * 100}%`;
  ui.timerLeftFill.style.width = timerWidth;
  ui.timerRightFill.style.width = timerWidth;
  ui.timerProgress.style.width = timerWidth;

  ui.timerShell.classList.remove("warning", "critical");
  ui.timerProgress.classList.remove("warning", "critical");

  if (state.timeLeft <= 5) {
    ui.timerShell.classList.add("critical");
    ui.timerProgress.classList.add("critical");
  } else if (state.timeLeft <= 10) {
    ui.timerShell.classList.add("warning");
    ui.timerProgress.classList.add("warning");
  }
}

function getQuestionDuration(question) {
  const round = state.rounds.find((item) => item.id === question?.roundId);
  return round?.durationSeconds || DEFAULT_QUIZ_DURATION;
}

function getOptionButtons() {
  return Array.from(ui.optionsContainer.querySelectorAll(".option-btn"));
}

function lockOptionButtons() {
  getOptionButtons().forEach((button) => {
    button.disabled = true;
  });
}

function normalizeAnswer(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/gu, "")
    .trim();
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

function playTimeUpBuzzer() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }

    const audioContext = new AudioContextClass();
    const schedule = [0, 0.22, 0.44];

    schedule.forEach((offset) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startTime = audioContext.currentTime + offset;
      const endTime = startTime + 0.12;

      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(210, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.08, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(startTime);
      oscillator.stop(endTime);
    });

    window.setTimeout(() => {
      audioContext.close().catch(() => {});
    }, 900);
  } catch (error) {
    console.warn("Time up buzzer unavailable", error);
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

  if (!ui.roundTransition.classList.contains("hidden") && event.key === "Enter") {
    continueRound();
    event.preventDefault();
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
ui.continueRoundBtn.addEventListener("click", continueRound);
ui.bonusNextBtn.addEventListener("click", nextBonusItem);
document.addEventListener("keydown", handleKeyboardControls);

loadQuestions();
