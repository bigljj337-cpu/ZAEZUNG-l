// Firebase SDK 로드 및 초기화
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getDatabase, ref, push, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// TODO: 나중에 선생님의 실제 Firebase 프로젝트 설정으로 교체해야 합니다.
const firebaseConfig = {
  apiKey: "임시_API_KEY",
  authDomain: "test-lotto.firebaseapp.com",
  databaseURL: "https://test-lotto-default-rtdb.firebaseio.com",
  projectId: "test-lotto",
  storageBucket: "test-lotto.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcde12345"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const recordsRef = ref(db, 'lottoRecords');

let globalRecords = []; // 서버에서 받아온 전체 기록을 임시 저장할 배열

// 서버의 데이터가 변경될 때마다 자동으로 실행되는 실시간 리스너
onValue(recordsRef, (snapshot) => {
    const data = snapshot.val();
    globalRecords = [];
    if (data) {
        Object.keys(data).forEach(key => {
            globalRecords.push(data[key]);
        });
    }
    renderLeaderboard();
});

// Web Audio API Context (브라우저 정책상 사용자 상호작용 후 활성화됨)
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();

function playSound(type) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    if (type === 'pop') {
        // 공이 튀어나올 때 나는 소리 (짧고 경쾌함)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.1);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === 'success') {
        // 성공적으로 제출했을 때 나는 소리 (띠리링~)
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        osc.frequency.setValueAtTime(600, audioCtx.currentTime + 0.1);
        osc.frequency.setValueAtTime(800, audioCtx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.4);
    } else if (type === 'error') {
        // 에러 발생 시 나는 소리 (삐-)
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, audioCtx.currentTime);
        osc.frequency.setValueAtTime(250, audioCtx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
    }
}

// 1~60번까지 숫자에 따른 테두리/색상 정의
function getBallColor(num) {
    if (num <= 10) return '#fbc400'; // 노랑
    if (num <= 20) return '#69c8f2'; // 파랑
    if (num <= 30) return '#ff7272'; // 빨강
    if (num <= 40) return '#aaaaaa'; // 회색
    if (num <= 50) return '#b0d840'; // 초록
    return '#c084fc'; // 보라 (51~60)
}

let drawCount = 0;
const MAX_DRAWS = 3;
let histories = [];
let selectedNumbers = null;

const drawBtn = document.getElementById('draw-btn');
const drawCountSpan = document.getElementById('draw-count');
const currentBallsContainer = document.getElementById('current-balls');
const historySection = document.getElementById('history-section');
const drawHistoryContainer = document.getElementById('draw-history');
const submissionSection = document.getElementById('submission-section');
const selectedNumbersDisplay = document.getElementById('selected-numbers-display');
const submitBtn = document.getElementById('submit-btn');
const playerNameInput = document.getElementById('player-name');
const leaderboardContainer = document.getElementById('leaderboard');

// 물리 엔진 설정
const dome = document.getElementById('machine-dome');
const domeRadius = 120; 
const ballRadius = 12; 
const physicsBalls = [];
let isDrawing = false;

function initMachine() {
    for (let i = 1; i <= 60; i++) {
        let el = document.createElement('div');
        el.className = 'physics-ball';
        el.textContent = i;
        const color = getBallColor(i);
        el.style.background = `radial-gradient(circle at 30% 30%, #fff 0%, ${color} 80%)`;
        dome.appendChild(el);
        
        physicsBalls.push({
            id: i,
            el: el,
            x: (Math.random() - 0.5) * 100,
            y: (Math.random() - 0.5) * 100,
            vx: 0,
            vy: 0
        });
    }
    requestAnimationFrame(physicsLoop);
}

function physicsLoop() {
    physicsBalls.forEach(b => {
        if (isDrawing) {
            b.vx += (Math.random() - 0.5) * 4;
            b.vy += (Math.random() - 0.5) * 4;
            b.vy -= 0.6; // 위로 부는 바람
            b.vx *= 0.99;
            b.vy *= 0.99;
        } else {
            b.vy += 0.8; // 중력
            b.vx *= 0.95;
            b.vy *= 0.95;
        }
        
        b.x += b.vx;
        b.y += b.vy;
        
        // 돔 벽면 충돌
        const distSq = b.x * b.x + b.y * b.y;
        const maxDist = domeRadius - ballRadius;
        if (distSq > maxDist * maxDist) {
            const dist = Math.sqrt(distSq);
            const nx = b.x / dist;
            const ny = b.y / dist;
            b.x = nx * maxDist;
            b.y = ny * maxDist;
            const dotProduct = b.vx * nx + b.vy * ny;
            b.vx -= 2 * dotProduct * nx;
            b.vy -= 2 * dotProduct * ny;
            b.vx *= 0.7;
            b.vy *= 0.7;
        }
    });
    
    // 공끼리의 충돌 (간단하게)
    for (let i = 0; i < physicsBalls.length; i++) {
        for (let j = i + 1; j < physicsBalls.length; j++) {
            let b1 = physicsBalls[i];
            let b2 = physicsBalls[j];
            let dx = b2.x - b1.x;
            let dy = b2.y - b1.y;
            let distSq = dx * dx + dy * dy;
            let minDist = ballRadius * 2;
            
            if (distSq < minDist * minDist) {
                let dist = Math.sqrt(distSq);
                if (dist === 0) { dx = Math.random()-0.5; dy = Math.random()-0.5; dist = 1; }
                let nx = dx / dist;
                let ny = dy / dist;
                let overlap = minDist - dist;
                
                b1.x -= nx * overlap * 0.5;
                b1.y -= ny * overlap * 0.5;
                b2.x += nx * overlap * 0.5;
                b2.y += ny * overlap * 0.5;
                
                let v1n = b1.vx * nx + b1.vy * ny;
                let v2n = b2.vx * nx + b2.vy * ny;
                let vDiff = v1n - v2n;
                
                let bounce = 0.5;
                b1.vx -= vDiff * bounce * nx;
                b1.vy -= vDiff * bounce * ny;
                b2.vx += vDiff * bounce * nx;
                b2.vy += vDiff * bounce * ny;
            }
        }
    }
    
    // 렌더링
    physicsBalls.forEach(b => {
        b.el.style.transform = `translate(calc(-50% + ${b.x}px), calc(-50% + ${b.y}px))`;
    });
    
    requestAnimationFrame(physicsLoop);
}

drawBtn.addEventListener('click', () => {
    if (drawCount >= MAX_DRAWS || isDrawing) return;
    
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    isDrawing = true;
    drawBtn.disabled = true;
    drawBtn.textContent = '기계 작동 중...';
    
    // 덜덜거리는 기계음 재생
    const rumbleOsc = audioCtx.createOscillator();
    const rumbleGain = audioCtx.createGain();
    rumbleOsc.type = 'sawtooth';
    rumbleOsc.frequency.setValueAtTime(50, audioCtx.currentTime);
    rumbleGain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    rumbleOsc.connect(rumbleGain);
    rumbleGain.connect(audioCtx.destination);
    rumbleOsc.start();
    
    const numbers = [];
    while (numbers.length < 6) {
        const rand = Math.floor(Math.random() * 60) + 1;
        if (!numbers.includes(rand)) {
            numbers.push(rand);
        }
    }
    numbers.sort((a, b) => a - b);
    
    currentBallsContainer.innerHTML = '';
    
    // 2초간 섞기 애니메이션 후 공 하나씩 뽑기
    setTimeout(() => {
        isDrawing = false;
        rumbleGain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
        setTimeout(() => rumbleOsc.stop(), 500);
        
        drawBtn.textContent = '공 나오는 중...';
        
        let popIndex = 0;
        const popInterval = setInterval(() => {
            const num = numbers[popIndex];
            const ball = document.createElement('div');
            ball.className = 'ball animate';
            ball.textContent = num;
            
            const color = getBallColor(num);
            ball.style.boxShadow = `inset -5px -5px 10px rgba(0,0,0,0.2), inset 5px 5px 10px rgba(255,255,255,0.8), 0 4px 15px ${color}80`;
            ball.style.border = `4px solid ${color}`;
            
            playSound('pop');
            currentBallsContainer.appendChild(ball);
            
            popIndex++;
            if (popIndex >= 6) {
                clearInterval(popInterval);
                finishDraw(numbers);
            }
        }, 500);
    }, 2000);
});

function finishDraw(numbers) {
    drawCount++;
    drawCountSpan.textContent = drawCount;
    histories.push(numbers);
    
    setTimeout(updateHistoryUI, 500);
    
    if (drawCount >= MAX_DRAWS) {
        drawBtn.disabled = true;
        drawBtn.textContent = '추첨 완료';
    } else {
        drawBtn.disabled = false;
        drawBtn.textContent = `추첨하기 (${drawCount}/3)`;
    }
}

function updateHistoryUI() {
    historySection.style.display = 'block';
    drawHistoryContainer.innerHTML = '';
    
    histories.forEach((nums, index) => {
        const item = document.createElement('div');
        item.className = 'history-item';
        
        const miniBalls = document.createElement('div');
        miniBalls.className = 'mini-balls';
        nums.forEach(num => {
            const mBall = document.createElement('div');
            mBall.className = 'mini-ball';
            mBall.textContent = num;
            mBall.style.border = `2px solid ${getBallColor(num)}`;
            miniBalls.appendChild(mBall);
        });
        
        const selectBtn = document.createElement('button');
        selectBtn.className = 'select-btn';
        selectBtn.textContent = '이 기록 선택';
        selectBtn.onclick = () => selectRecord(index, item);
        
        item.appendChild(miniBalls);
        item.appendChild(selectBtn);
        drawHistoryContainer.appendChild(item);
    });
}

function selectRecord(index, itemElement) {
    playSound('pop');
    selectedNumbers = histories[index];
    
    // 기존 선택 초기화
    document.querySelectorAll('.history-item').forEach(el => el.classList.remove('selected'));
    document.querySelectorAll('.select-btn').forEach(btn => btn.textContent = '이 기록 선택');
    
    // 현재 선택 강조
    itemElement.classList.add('selected');
    itemElement.querySelector('.select-btn').textContent = '✅ 선택됨';
    
    submissionSection.style.display = 'block';
    selectedNumbersDisplay.textContent = selectedNumbers.join(', ');
    
    submissionSection.scrollIntoView({ behavior: 'smooth' });
}

submitBtn.addEventListener('click', () => {
    const name = playerNameInput.value.trim();
    if (!name) {
        playSound('error');
        alert('이름을 입력해주세요!');
        playerNameInput.focus();
        return;
    }
    
    if (!selectedNumbers) {
        playSound('error');
        alert('추첨 기록을 선택해주세요!');
        return;
    }
    
    // 서버에서 불러온 데이터(globalRecords)를 기반으로 중복 검사
    if (globalRecords.some(r => r.name === name)) {
        playSound('error');
        alert('이미 참여한 이름입니다. 한 번만 참여 가능합니다!');
        return;
    }
    
    // Firebase 서버에 데이터 추가 (push)
    push(recordsRef, { name, numbers: selectedNumbers, timestamp: new Date().toISOString() });
    
    playSound('success');
    alert(`🎉 ${name}님의 기록이 성공적으로 등록되었습니다! 🎉`);
    
    // 다음 사람을 위해 게임 초기화
    resetGame();
    // 리더보드는 onValue 리스너가 감지해서 자동으로 업데이트 합니다.
});

function resetGame() {
    drawCount = 0;
    histories = [];
    selectedNumbers = null;
    drawCountSpan.textContent = '0';
    drawBtn.disabled = false;
    drawBtn.textContent = '추첨하기 (0/3)';
    
    currentBallsContainer.innerHTML = `
        <div class="ball placeholder">?</div>
        <div class="ball placeholder">?</div>
        <div class="ball placeholder">?</div>
        <div class="ball placeholder">?</div>
        <div class="ball placeholder">?</div>
        <div class="ball placeholder">?</div>
    `;
    
    historySection.style.display = 'none';
    submissionSection.style.display = 'none';
    playerNameInput.value = '';
    
    // 맨 위로 스크롤
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderLeaderboard() {
    leaderboardContainer.innerHTML = '';
    
    if (globalRecords.length === 0) {
        leaderboardContainer.innerHTML = '<div class="empty-message">아직 참여한 기록이 없습니다. 첫 번째 참여자가 되어보세요!</div>';
        return;
    }
    
    // 최신 기록이 위로 오도록 정렬 (배열 복사 후 정렬)
    const sortedRecords = [...globalRecords].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    sortedRecords.forEach(record => {
        const item = document.createElement('div');
        item.className = 'leaderboard-item';
        
        const nameEl = document.createElement('div');
        nameEl.className = 'name';
        nameEl.textContent = record.name;
        
        const miniBalls = document.createElement('div');
        miniBalls.className = 'mini-balls';
        record.numbers.forEach(num => {
            const mBall = document.createElement('div');
            mBall.className = 'mini-ball';
            mBall.textContent = num;
            mBall.style.border = `2px solid ${getBallColor(num)}`;
            miniBalls.appendChild(mBall);
        });
        
        item.appendChild(nameEl);
        item.appendChild(miniBalls);
        leaderboardContainer.appendChild(item);
    });
}

// 페이지 로드 시 기계 초기화 (리더보드는 Firebase onValue가 불러옴)
initMachine();
