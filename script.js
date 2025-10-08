import confetti from 'canvas-confetti';

const DIFFICULTIES = {
    easy:   { ROWS: 12, COLS: 12, MINES: 20, CELL_SIZE: 24 },
    medium: { ROWS: 16, COLS: 16, MINES: 40, CELL_SIZE: 24 },
    hard:   { ROWS: 16, COLS: 30, MINES: 99, CELL_SIZE: 22 }
};

let currentDifficulty = 'easy';
let { ROWS, COLS, MINES, CELL_SIZE } = DIFFICULTIES[currentDifficulty];

const grid = document.getElementById('grid');
const mineCounter = document.getElementById('mine-counter');
const timerDisplay = document.getElementById('timer');
const resetButton = document.getElementById('reset-button');
const modal = document.getElementById('modal');
const modalMessage = document.getElementById('modal-message');
const modalResetButton = document.getElementById('modal-reset-button');
const difficultyButtons = document.querySelectorAll('.difficulty-btn');

let board = [];
let firstClick = true;
let gameOver = false;
let flagsPlaced = 0;
let timerInterval;
let time = 0;
let cellsRevealed = 0;

const audioContext = new (window.AudioContext || window.webkitAudioContext)();
const sounds = {};

async function loadSound(name, url) {
    try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        sounds[name] = audioBuffer;
    } catch (e) {
        console.error(`Failed to load sound: ${name}`, e);
    }
}

function playSound(name) {
    if (sounds[name] && audioContext.state === 'running') {
        const source = audioContext.createBufferSource();
        source.buffer = sounds[name];
        source.connect(audioContext.destination);
        source.start(0);
    }
}

function createBoard() {
    const root = document.documentElement;
    root.style.setProperty('--grid-rows', ROWS);
    root.style.setProperty('--grid-cols', COLS);
    root.style.setProperty('--cell-size', `${CELL_SIZE}px`);

    for (let i = 0; i < ROWS; i++) {
        board[i] = [];
        for (let j = 0; j < COLS; j++) {
            const cell = document.createElement('button');
            cell.classList.add('cell');
            cell.dataset.row = i;
            cell.dataset.col = j;
            grid.appendChild(cell);

            board[i][j] = {
                element: cell,
                isMine: false,
                isRevealed: false,
                isFlagged: false,
                adjacentMines: 0,
            };

            cell.addEventListener('click', () => handleCellClick(i, j));
            cell.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                handleCellRightClick(i, j);
            });
        }
    }
}

function handleCellClick(row, col) {
    if (gameOver) return;

    // Resume AudioContext on user gesture
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }

    const cellData = board[row][col];
    const mode = document.querySelector('input[name="mode"]:checked').value;

    // Chording logic: if a revealed cell with a number is clicked
    if (cellData.isRevealed && cellData.adjacentMines > 0) {
        if (mode === 'mine') { // Only allow chording in mine mode
            handleChord(row, col);
        }
        return;
    }

    if (cellData.isRevealed) return;

    if (firstClick) {
        placeMines(row, col);
        startTimer();
        firstClick = false;
    }
    
    if (mode === 'flag') {
        toggleFlag(row, col);
    } else {
        if (cellData.isFlagged) return;
        
        if (cellData.isMine) {
            playSound('explosion');
            endGame(false, row, col);
            return;
        }

        revealCell(row, col);
        playSound('click');
        checkWinCondition();
    }
}

function handleCellRightClick(row, col) {
     if (gameOver || board[row][col].isRevealed) return;
     if (audioContext.state === 'suspended') audioContext.resume();
     toggleFlag(row, col);
}

function handleChord(row, col) {
    const cellData = board[row][col];
    let adjacentFlags = 0;

    for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
            if (x === 0 && y === 0) continue;
            const ni = row + x;
            const nj = col + y;
            if (ni >= 0 && ni < ROWS && nj >= 0 && nj < COLS && board[ni][nj].isFlagged) {
                adjacentFlags++;
            }
        }
    }

    if (adjacentFlags === cellData.adjacentMines) {
        let anyCellClicked = false;
        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                if (x === 0 && y === 0) continue;
                const ni = row + x;
                const nj = col + y;

                if (ni >= 0 && ni < ROWS && nj >= 0 && nj < COLS) {
                    const neighbor = board[ni][nj];
                    if (!neighbor.isRevealed && !neighbor.isFlagged) {
                        if (neighbor.isMine) {
                            playSound('explosion');
                            endGame(false, ni, nj);
                            return; // Game over
                        }
                        revealCell(ni, nj);
                        anyCellClicked = true;
                    }
                }
            }
        }
        if (anyCellClicked) {
            playSound('click');
        }
        checkWinCondition();
    }
}

function placeMines(initialRow, initialCol) {
    let minesPlaced = 0;
    while (minesPlaced < MINES) {
        const row = Math.floor(Math.random() * ROWS);
        const col = Math.floor(Math.random() * COLS);

        if (!board[row][col].isMine && (row !== initialRow || col !== initialCol)) {
            board[row][col].isMine = true;
            minesPlaced++;
        }
    }
    calculateAdjacentMines();
}

function calculateAdjacentMines() {
    for (let i = 0; i < ROWS; i++) {
        for (let j = 0; j < COLS; j++) {
            if (board[i][j].isMine) continue;
            let count = 0;
            for (let x = -1; x <= 1; x++) {
                for (let y = -1; y <= 1; y++) {
                    const ni = i + x;
                    const nj = j + y;
                    if (ni >= 0 && ni < ROWS && nj >= 0 && nj < COLS && board[ni][nj].isMine) {
                        count++;
                    }
                }
            }
            board[i][j].adjacentMines = count;
        }
    }
}

function revealCell(row, col) {
    const cellData = board[row][col];
    if (cellData.isRevealed || cellData.isFlagged) return;

    cellData.isRevealed = true;
    cellData.element.classList.add('revealed');
    cellsRevealed++;

    if (cellData.adjacentMines > 0) {
        cellData.element.textContent = cellData.adjacentMines;
        cellData.element.dataset.count = cellData.adjacentMines;
    } else {
        // Flood fill for empty cells
        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                const ni = row + x;
                const nj = col + y;
                if (ni >= 0 && ni < ROWS && nj >= 0 && nj < COLS) {
                    revealCell(ni, nj);
                }
            }
        }
    }
}

function toggleFlag(row, col) {
    const cellData = board[row][col];
    if (cellData.isRevealed) return;

    cellData.isFlagged = !cellData.isFlagged;
    if (cellData.isFlagged) {
        playSound('flag');
        cellData.element.classList.add('flagged');
        flagsPlaced++;
    } else {
        playSound('unflag');
        cellData.element.classList.remove('flagged');
        flagsPlaced--;
    }
    updateMineCounter();
}

function updateMineCounter() {
    const remaining = MINES - flagsPlaced;
    mineCounter.textContent = `🚩 ${remaining.toString().padStart(3, '0')}`;
}

function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    time = 0;
    timerInterval = setInterval(() => {
        time++;
        timerDisplay.textContent = `⏰ ${time.toString().padStart(3, '0')}`;
    }, 1000);
}

function endGame(isWin, hitRow, hitCol) {
    gameOver = true;
    clearInterval(timerInterval);
    resetButton.textContent = isWin ? '😎' : '😵';

    // Reveal all mines
    board.forEach((row, r) => {
        row.forEach((cell, c) => {
            if (cell.isMine) {
                cell.element.classList.add('mine');
                 if(r === hitRow && c === hitCol){
                    cell.element.classList.add('mine-hit');
                 }
            }
            if (!cell.isMine && cell.isFlagged) {
                 cell.element.textContent = '❌';
            }
        });
    });

    setTimeout(() => {
        modal.classList.remove('hidden');
        modalMessage.textContent = isWin ? 'You Win!' : 'Game Over!';
        if (isWin) {
            playSound('win');
            launchConfetti();
        }
    }, 1000);
}

function checkWinCondition() {
    if (cellsRevealed === ROWS * COLS - MINES) {
        endGame(true);
    }
}

function launchConfetti() {
    confetti({
        particleCount: 150,
        spread: 180,
        origin: { y: 0.6 }
    });
}

function resetGame() {
    gameOver = false;
    firstClick = true;
    flagsPlaced = 0;
    cellsRevealed = 0;
    time = 0;
    clearInterval(timerInterval);

    grid.innerHTML = '';
    board = [];
    createBoard();

    updateMineCounter();
    timerDisplay.textContent = '⏰ 000';
    resetButton.textContent = '🙂';
    modal.classList.add('hidden');
}

function handleDifficultyChange(e) {
    const newDifficulty = e.target.dataset.difficulty;
    if (newDifficulty === currentDifficulty) return;

    currentDifficulty = newDifficulty;
    ({ ROWS, COLS, MINES, CELL_SIZE } = DIFFICULTIES[currentDifficulty]);
    
    difficultyButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.difficulty === newDifficulty);
    });

    resetGame();
}

async function init() {
    await Promise.all([
        loadSound('click', 'click.mp3'),
        loadSound('flag', 'flag.mp3'),
        loadSound('unflag', 'unflag.mp3'),
        loadSound('explosion', 'explosion.mp3'),
        loadSound('win', 'win.mp3')
    ]);
    resetGame();
    resetButton.addEventListener('click', resetGame);
    modalResetButton.addEventListener('click', resetGame);

    difficultyButtons.forEach(button => {
        button.addEventListener('click', handleDifficultyChange);
    });
}

init();