/**
 * 구구단 1분 스피드 챌린지 - Core Logic
 */

// ==========================================
// 1. Audio Synthesizer (Web Audio API)
// ==========================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = localStorage.getItem('gugudan_sound') !== 'false';
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    localStorage.setItem('gugudan_sound', this.soundEnabled);
    return this.soundEnabled;
  }

  playTone(freq, type = 'sine', duration = 0.1, gainVal = 0.15, startTimeOffset = 0) {
    if (!this.soundEnabled) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = this.ctx.currentTime + startTimeOffset;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(start);
      osc.stop(start + duration);
    } catch (e) {
      console.warn('Audio playback failed', e);
    }
  }

  playCountdownTick() {
    this.playTone(600, 'triangle', 0.08, 0.2);
  }

  playStartSound() {
    this.playTone(523.25, 'sine', 0.15, 0.25, 0);       // C5
    this.playTone(659.25, 'sine', 0.15, 0.25, 0.1);     // E5
    this.playTone(783.99, 'sine', 0.35, 0.3, 0.2);      // G5
  }

  playCorrectSound() {
    this.playTone(587.33, 'triangle', 0.1, 0.2, 0);     // D5
    this.playTone(880.00, 'triangle', 0.2, 0.25, 0.06); // A5
  }

  playComboSound(combo) {
    const baseFreq = Math.min(1200, 523 + (combo * 45));
    this.playTone(baseFreq, 'sine', 0.08, 0.25, 0);
    this.playTone(baseFreq * 1.25, 'sine', 0.18, 0.25, 0.05);
  }

  playWrongSound() {
    this.playTone(180, 'sawtooth', 0.2, 0.2, 0);
    this.playTone(130, 'sawtooth', 0.25, 0.2, 0.1);
  }

  playFinishFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      this.playTone(freq, 'triangle', 0.35, 0.3, i * 0.12);
    });
  }
}

// ==========================================
// 2. Confetti Particle System
// ==========================================
class ConfettiEffect {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.animationId = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  launch() {
    this.particles = [];
    const colors = ['#6366f1', '#38bdf8', '#ec4899', '#f59e0b', '#10b981', '#ffffff'];
    const count = 120;

    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: this.canvas.width / 2,
        y: this.canvas.height / 2 + 50,
        vx: (Math.random() - 0.5) * 22,
        vy: (Math.random() - 0.8) * 24 - 4,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 12,
        gravity: 0.45,
        alpha: 1,
        decay: Math.random() * 0.012 + 0.008
      });
    }

    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animate();
  }

  animate() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    let activeCount = 0;
    this.particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rotation += p.rotationSpeed;
      p.alpha -= p.decay;

      if (p.alpha > 0) {
        activeCount++;
        this.ctx.save();
        this.ctx.globalAlpha = Math.max(0, p.alpha);
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate((p.rotation * Math.PI) / 180);
        this.ctx.fillStyle = p.color;
        this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        this.ctx.restore();
      }
    });

    if (activeCount > 0) {
      this.animationId = requestAnimationFrame(() => this.animate());
    } else {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

// ==========================================
// 3. Main Game Controller
// ==========================================
class GugudanGame {
  constructor() {
    this.TOTAL_TIME = 60; // 60초
    this.sound = new SoundEngine();
    this.confetti = new ConfettiEffect('confettiCanvas');

    // DOM Elements
    this.screens = {
      start: document.getElementById('startScreen'),
      game: document.getElementById('gameScreen'),
      result: document.getElementById('resultScreen')
    };

    // Header & Global UI
    this.topScoreDisplay = document.getElementById('topScoreDisplay');
    this.soundToggleBtn = document.getElementById('soundToggleBtn');
    this.soundIcon = document.getElementById('soundIcon');
    this.toast = document.getElementById('toastMessage');

    // Start Screen Elements
    this.startBtn = document.getElementById('startBtn');
    this.modeChips = document.querySelectorAll('.mode-chip');
    this.startBestScore = document.getElementById('startBestScore');
    this.startBestAccuracy = document.getElementById('startBestAccuracy');

    // Game Screen Elements
    this.timeLeftElem = document.getElementById('timeLeft');
    this.timerBox = document.getElementById('timerBox');
    this.timeProgressBar = document.getElementById('timeProgressBar');
    this.liveCorrect = document.getElementById('liveCorrect');
    this.liveWrong = document.getElementById('liveWrong');
    this.comboContainer = document.getElementById('comboContainer');
    this.comboBadge = document.getElementById('comboBadge');
    this.comboText = document.getElementById('comboText');
    this.questionCard = document.getElementById('questionCard');
    this.questionCountDisplay = document.getElementById('questionCountDisplay');
    this.num1Elem = document.getElementById('num1');
    this.num2Elem = document.getElementById('num2');
    this.displayInput = document.getElementById('displayInput');
    this.answerInput = document.getElementById('answerInput');
    this.submitBtn = document.getElementById('submitBtn');
    this.historyBar = document.getElementById('historyBar');
    this.keypadBtns = document.querySelectorAll('.key-btn');

    // Countdown Overlay
    this.countdownOverlay = document.getElementById('countdownOverlay');
    this.countdownNumber = document.getElementById('countdownNumber');

    // Result Screen Elements
    this.rankBadgeIcon = document.getElementById('rankBadgeIcon');
    this.rankTitle = document.getElementById('rankTitle');
    this.newRecordTag = document.getElementById('newRecordTag');
    this.finalCorrectCount = document.getElementById('finalCorrectCount');
    this.finalAccuracy = document.getElementById('finalAccuracy');
    this.finalSpeed = document.getElementById('finalSpeed');
    this.finalMaxCombo = document.getElementById('finalMaxCombo');
    this.finalWrongCount = document.getElementById('finalWrongCount');
    this.wrongNotesCount = document.getElementById('wrongNotesCount');
    this.wrongList = document.getElementById('wrongList');
    this.retryBtn = document.getElementById('retryBtn');
    this.shareBtn = document.getElementById('shareBtn');

    // State Variables
    this.mode = 'all'; // 'all' (2~9), 'basic' (2~5), 'advanced' (6~9), 'master' (11~19)
    this.isPlaying = false;
    this.timeLeft = this.TOTAL_TIME;
    this.timerInterval = null;
    this.startTime = 0;
    
    this.currentQuestion = { num1: 0, num2: 0, answer: 0 };
    this.questionIndex = 0;
    this.correctCount = 0;
    this.wrongCount = 0;
    this.currentCombo = 0;
    this.maxCombo = 0;
    this.wrongNotes = [];
    this.lastProblem = '';

    this.initEventListeners();
    this.loadRecords();
    this.updateSoundIcon();
  }

  initEventListeners() {
    // Sound Toggle
    this.soundToggleBtn.addEventListener('click', () => {
      const enabled = this.sound.toggleSound();
      this.updateSoundIcon();
      this.showToast(enabled ? '소리가 켜졌습니다 🔊' : '소리가 꺼졌습니다 🔇');
    });

    // Mode Selector Chips
    this.modeChips.forEach(chip => {
      chip.addEventListener('click', () => {
        this.modeChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.mode = chip.dataset.mode;
        this.loadRecords();
      });
    });

    // Start Button
    this.startBtn.addEventListener('click', () => this.startCountdown());

    // Submit Answer Event (Enter or Submit Button)
    this.submitBtn.addEventListener('click', () => this.checkCurrentAnswer());
    
    this.answerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.checkCurrentAnswer();
      }
    });

    // Sync input preview with real input value
    this.answerInput.addEventListener('input', () => {
      const val = this.answerInput.value.trim();
      this.displayInput.textContent = val !== '' ? val : '?';
    });

    // Virtual Keypad Button handling
    this.keypadBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.key;
        this.handleVirtualKey(key);
      });
    });

    // Result Action Buttons
    this.retryBtn.addEventListener('click', () => {
      this.showScreen('start');
      this.loadRecords();
    });

    this.shareBtn.addEventListener('click', () => this.copyResultToClipboard());

    // Keep focus on input for seamless desktop gameplay
    document.addEventListener('click', (e) => {
      if (this.isPlaying && !e.target.closest('.key-btn') && !e.target.closest('#soundToggleBtn')) {
        this.answerInput.focus();
      }
    });
  }

  updateSoundIcon() {
    this.soundIcon.textContent = this.sound.soundEnabled ? '🔊' : '🔇';
  }

  showScreen(screenName) {
    Object.values(this.screens).forEach(screen => screen.classList.remove('active'));
    if (this.screens[screenName]) {
      this.screens[screenName].classList.add('active');
    }
  }

  showToast(msg) {
    this.toast.textContent = msg;
    this.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast.classList.remove('show');
    }, 2200);
  }

  loadRecords() {
    const records = JSON.parse(localStorage.getItem('gugudan_records') || '{}');
    const modeRecord = records[this.mode] || { bestScore: 0, bestAccuracy: 0 };
    
    this.topScoreDisplay.textContent = `${modeRecord.bestScore}개`;
    this.startBestScore.textContent = `${modeRecord.bestScore} 문제`;
    this.startBestAccuracy.textContent = `${modeRecord.bestAccuracy}%`;
  }

  saveRecord(score, accuracy) {
    const records = JSON.parse(localStorage.getItem('gugudan_records') || '{}');
    const prev = records[this.mode] || { bestScore: 0, bestAccuracy: 0 };
    
    const isNewRecord = score > prev.bestScore;
    const newBestScore = Math.max(score, prev.bestScore);
    const newBestAcc = Math.max(accuracy, prev.bestAccuracy);

    records[this.mode] = {
      bestScore: newBestScore,
      bestAccuracy: newBestAcc
    };

    localStorage.setItem('gugudan_records', JSON.stringify(records));
    return isNewRecord;
  }

  // ==========================================
  // Game Flow: Countdown -> Play -> Finish
  // ==========================================
  startCountdown() {
    this.sound.init();
    this.countdownOverlay.classList.add('active');
    let count = 3;
    this.countdownNumber.textContent = count;
    this.sound.playCountdownTick();

    const countInterval = setInterval(() => {
      count--;
      if (count > 0) {
        this.countdownNumber.textContent = count;
        this.sound.playCountdownTick();
      } else if (count === 0) {
        this.countdownNumber.textContent = 'GO!';
        this.sound.playStartSound();
      } else {
        clearInterval(countInterval);
        this.countdownOverlay.classList.remove('active');
        this.startGameplay();
      }
    }, 850);
  }

  startGameplay() {
    this.isPlaying = true;
    this.timeLeft = this.TOTAL_TIME;
    this.questionIndex = 0;
    this.correctCount = 0;
    this.wrongCount = 0;
    this.currentCombo = 0;
    this.maxCombo = 0;
    this.wrongNotes = [];
    this.historyBar.innerHTML = '';

    // Reset UI
    this.liveCorrect.textContent = '0';
    this.liveWrong.textContent = '0';
    this.comboBadge.classList.remove('visible');
    this.timerBox.classList.remove('warning');
    this.timeProgressBar.classList.remove('warning');
    this.timeProgressBar.style.width = '100%';
    this.timeLeftElem.textContent = this.TOTAL_TIME;

    this.showScreen('game');
    this.answerInput.value = '';
    this.displayInput.textContent = '?';
    this.answerInput.focus();

    this.startTime = Date.now();
    this.nextQuestion();

    // High precision timer loop
    if (this.timerInterval) clearInterval(this.timerInterval);
    const endTime = Date.now() + this.TOTAL_TIME * 1000;

    this.timerInterval = setInterval(() => {
      const now = Date.now();
      const remainingMs = Math.max(0, endTime - now);
      const remainingSec = Math.ceil(remainingMs / 1000);
      const progressPercent = (remainingMs / (this.TOTAL_TIME * 1000)) * 100;

      this.timeLeftElem.textContent = remainingSec;
      this.timeProgressBar.style.width = `${progressPercent}%`;

      // Warning visual state for last 10 seconds
      if (remainingSec <= 10) {
        this.timerBox.classList.add('warning');
        this.timeProgressBar.classList.add('warning');
      }

      if (remainingMs <= 0) {
        clearInterval(this.timerInterval);
        this.endGame();
      }
    }, 100);
  }

  generateQuestion() {
    let n1, n2;
    let attempts = 0;

    do {
      attempts++;
      if (this.mode === 'basic') {
        n1 = Math.floor(Math.random() * 4) + 2; // 2 ~ 5단
        n2 = Math.floor(Math.random() * 9) + 1; // 1 ~ 9
      } else if (this.mode === 'advanced') {
        n1 = Math.floor(Math.random() * 4) + 6; // 6 ~ 9단
        n2 = Math.floor(Math.random() * 9) + 1; // 1 ~ 9
      } else if (this.mode === 'master') {
        n1 = Math.floor(Math.random() * 9) + 11; // 11 ~ 19단
        n2 = Math.floor(Math.random() * 19) + 1; // 1 ~ 19
      } else {
        // default 'all'
        n1 = Math.floor(Math.random() * 8) + 2; // 2 ~ 9단
        n2 = Math.floor(Math.random() * 9) + 1; // 1 ~ 9
      }
    } while (`${n1}x${n2}` === this.lastProblem && attempts < 10);

    this.lastProblem = `${n1}x${n2}`;
    return {
      num1: n1,
      num2: n2,
      answer: n1 * n2
    };
  }

  nextQuestion() {
    this.questionIndex++;
    this.currentQuestion = this.generateQuestion();

    this.questionCountDisplay.textContent = `문제 #${this.questionIndex}`;
    this.num1Elem.textContent = this.currentQuestion.num1;
    this.num2Elem.textContent = this.currentQuestion.num2;
    this.answerInput.value = '';
    this.displayInput.textContent = '?';
    this.answerInput.focus();
  }

  handleVirtualKey(key) {
    if (!this.isPlaying) return;

    let currentVal = this.answerInput.value;
    if (key === 'clear') {
      currentVal = '';
    } else if (key === 'backspace') {
      currentVal = currentVal.slice(0, -1);
    } else {
      if (currentVal.length < 5) {
        currentVal += key;
      }
    }

    this.answerInput.value = currentVal;
    this.displayInput.textContent = currentVal !== '' ? currentVal : '?';
    this.answerInput.focus();
  }

  checkCurrentAnswer() {
    if (!this.isPlaying) return;

    const inputVal = this.answerInput.value.trim();
    if (inputVal === '') return;

    const userAns = parseInt(inputVal, 10);
    const isCorrect = userAns === this.currentQuestion.answer;

    if (isCorrect) {
      this.handleCorrect();
    } else {
      this.handleWrong(userAns);
    }

    this.nextQuestion();
  }

  handleCorrect() {
    this.correctCount++;
    this.currentCombo++;
    if (this.currentCombo > this.maxCombo) {
      this.maxCombo = this.currentCombo;
    }

    this.liveCorrect.textContent = this.correctCount;

    // Trigger visual flash
    this.questionCard.classList.remove('correct-flash');
    void this.questionCard.offsetWidth; // trigger reflow
    this.questionCard.classList.add('correct-flash');

    // Combo system
    if (this.currentCombo >= 3) {
      this.comboText.textContent = `${this.currentCombo} COMBO! 🔥`;
      this.comboBadge.classList.add('visible');
      this.sound.playComboSound(this.currentCombo);
    } else {
      this.comboBadge.classList.remove('visible');
      this.sound.playCorrectSound();
    }

    // Add to history stream
    this.addHistoryBadge(true, `${this.currentQuestion.num1}×${this.currentQuestion.num2}=${this.currentQuestion.answer}`);
  }

  handleWrong(userAns) {
    this.wrongCount++;
    this.currentCombo = 0;
    this.liveWrong.textContent = this.wrongCount;
    this.comboBadge.classList.remove('visible');

    // Trigger shake animation
    this.questionCard.classList.remove('wrong-shake');
    void this.questionCard.offsetWidth;
    this.questionCard.classList.add('wrong-shake');

    this.sound.playWrongSound();

    // Log to wrong notes
    this.wrongNotes.push({
      num1: this.currentQuestion.num1,
      num2: this.currentQuestion.num2,
      answer: this.currentQuestion.answer,
      userAns: isNaN(userAns) ? '미입력' : userAns
    });

    // Add to history stream
    this.addHistoryBadge(false, `${this.currentQuestion.num1}×${this.currentQuestion.num2}=${this.currentQuestion.answer}`);
  }

  addHistoryBadge(isCorrect, text) {
    const badge = document.createElement('div');
    badge.className = `history-item ${isCorrect ? 'correct' : 'wrong'}`;
    badge.innerHTML = `<span>${isCorrect ? '✓' : '✗'}</span> ${text}`;
    this.historyBar.prepend(badge);

    // Limit history count
    if (this.historyBar.children.length > 15) {
      this.historyBar.removeChild(this.historyBar.lastChild);
    }
  }

  // ==========================================
  // Game Termination & Results Evaluation
  // ==========================================
  endGame() {
    this.isPlaying = false;
    clearInterval(this.timerInterval);
    this.sound.playFinishFanfare();

    const totalAttempted = this.correctCount + this.wrongCount;
    const accuracy = totalAttempted > 0 ? Math.round((this.correctCount / totalAttempted) * 100) : 0;
    const speed = this.correctCount > 0 ? (this.TOTAL_TIME / this.correctCount).toFixed(1) : '-';

    // Save and check for record
    const isNewRecord = this.saveRecord(this.correctCount, accuracy);

    // Evaluate Title & Grade
    const rankInfo = this.getRankInfo(this.correctCount);

    // Populate Results Screen
    this.rankBadgeIcon.textContent = rankInfo.icon;
    this.rankTitle.textContent = rankInfo.title;
    this.finalCorrectCount.textContent = this.correctCount;
    this.finalAccuracy.textContent = `${accuracy}%`;
    this.finalSpeed.textContent = speed !== '-' ? `${speed}초/문제` : '0개';
    this.finalMaxCombo.textContent = `${this.maxCombo}회`;
    this.finalWrongCount.textContent = `${this.wrongCount}개`;

    if (isNewRecord && this.correctCount > 0) {
      this.newRecordTag.classList.remove('hidden');
      this.confetti.launch();
    } else {
      this.newRecordTag.classList.add('hidden');
      if (this.correctCount >= 20) {
        this.confetti.launch();
      }
    }

    // Populate Wrong Notes List
    this.populateWrongNotes();

    this.showScreen('result');
  }

  getRankInfo(count) {
    if (count >= 45) return { icon: '👑', title: '구구단 신의 경지 (God)' };
    if (count >= 35) return { icon: '⚡', title: '빛의 암산왕 (Grandmaster)' };
    if (count >= 25) return { icon: '🥇', title: '구구단 달인 (Master)' };
    if (count >= 18) return { icon: '🥈', title: '구구단 고수 (Expert)' };
    if (count >= 10) return { icon: '🥉', title: '구구단 모험가 (Adventurer)' };
    return { icon: '🌱', title: '구구단 새싹 꿈나무 (Beginner)' };
  }

  populateWrongNotes() {
    this.wrongNotesCount.textContent = `${this.wrongNotes.length}개`;
    this.wrongList.innerHTML = '';

    if (this.wrongNotes.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'no-wrong-msg';
      msg.textContent = '🎉 틀린 문제가 없습니다! 완벽해요!';
      this.wrongList.appendChild(msg);
      return;
    }

    this.wrongNotes.forEach(item => {
      const noteElem = document.createElement('div');
      noteElem.className = 'wrong-item';
      noteElem.innerHTML = `
        <span class="wrong-exp">${item.num1} × ${item.num2}</span>
        <span class="wrong-ans">= ${item.answer}</span>
        <span class="my-wrong">내 답: ${item.userAns}</span>
      `;
      this.wrongList.appendChild(noteElem);
    });
  }

  copyResultToClipboard() {
    const totalAttempted = this.correctCount + this.wrongCount;
    const accuracy = totalAttempted > 0 ? Math.round((this.correctCount / totalAttempted) * 100) : 0;
    const rankInfo = this.getRankInfo(this.correctCount);

    const shareText = 
`⚡ [구구단 1분 스피드 챌린지 결과] ⚡
🏆 등급: ${rankInfo.icon} ${rankInfo.title}
🎯 맞힌 문제: ${this.correctCount}개
📈 정확도: ${accuracy}%
🔥 최대 콤보: ${this.maxCombo}회
⏱️ 평균 속도: ${(this.TOTAL_TIME / (this.correctCount || 1)).toFixed(1)}초/문제

나의 구구단 스피드 랭킹에 도전해보세요!`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText).then(() => {
        this.showToast('📋 결과가 클립보드에 복사되었습니다!');
      }).catch(() => {
        this.fallbackCopyText(shareText);
      });
    } else {
      this.fallbackCopyText(shareText);
    }
  }

  fallbackCopyText(text) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      this.showToast('📋 결과가 클립보드에 복사되었습니다!');
    } catch (err) {
      this.showToast('복사에 실패했습니다.');
    }
    document.body.removeChild(textArea);
  }
}

// Initialize on DOM load
window.addEventListener('DOMContentLoaded', () => {
  window.gameApp = new GugudanGame();
});
