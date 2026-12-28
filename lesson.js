const board = document.querySelector('#board');
const promptLine = document.querySelector('#prompt');
const progress = document.querySelector('#progress');
const keys = document.querySelector('#keys');
const answer = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
// Each turn has three visible clues in the highlighted row or column.
const moves = [[2, 'row'], [5, 'row'], [13, 'column'], [8, 'row'], [15, 'row']];
let turn = 0;
function render() {
  const done = turn === moves.length;
  const [target, axis] = moves[turn] || [];
  const inLine = i => axis === 'row' ? (i >> 2) === (target >> 2) : i % 4 === target % 4;
  const clues = [];
  board.replaceChildren();
  answer.forEach((value, i) => {
    const cell = document.createElement('span');
    const order = moves.findIndex(move => move[0] === i);
    const visible = order < turn;
    cell.textContent = visible ? value : i === target ? '?' : '';
    if (!done && inLine(i)) {
      cell.classList.add('line');
      if (visible) clues.push(value);
    }
    if (i === target) cell.classList.add('target');
    if (order >= 0 && visible) cell.classList.add('ink');
    board.append(cell);
  });
  progress.textContent = done ? 'Solved' : (turn + 1) + ' / ' + moves.length;
  const question = done ? 'Solved! Each row, column and box has all four numbers.' :
      'Which number from 1 to 4 is missing in the green ' + axis + '?';
  promptLine.textContent = question;
  keys.replaceChildren();
  for (const n of done ? ['Play again'] : [1, 2, 3, 4]) {
    const button = document.createElement('button');
    button.textContent = n;
    button.onclick = () => {
      if (!done && n !== answer[target]) {
        promptLine.textContent = 'The ' + axis + ' already has ' + clues.join(', ') + '. Try again.';
        return;
      }
      const keyboard = button.matches(':focus-visible');
      turn = done ? 0 : turn + 1;
      render();
      if (keyboard) keys.firstElementChild.focus({preventScroll: true});
    };
    keys.append(button);
  }
}
render();
