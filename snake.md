---
title: Snake
permalink: /snake/
layout: default
section: snake
description: The classic Snake game, rebuilt in the browser with Claude Opus 5.5.
scripts:
  - /assets/js/snake.js
---
<div class="wrap sn" data-snake>
  <div class="ph">
    <div class="kicker">Side project</div>
    <h1>Snake<span class="hl">.</span></h1>
    <p class="lede">The classic, rebuilt in the browser with Claude Opus 5.5. Eat the amber dots, grab the gold diamonds before they vanish, and don't bite yourself.</p>
    <ul class="how">
      <li><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to steer</li>
      <li><kbd>Space</kbd> to pause · <kbd>R</kbd> to restart</li>
    </ul>
    <div class="opts">
      <div><div class="lbl">Mode</div><div class="seg" role="group" aria-label="Game mode"><button type="button" data-mode="classic">Classic</button><button type="button" data-mode="wrap">Wrap</button></div></div>
      <div><div class="lbl">Sound</div><button class="tog" type="button" data-sound>Sound off</button></div>
      <p class="note">Classic: walls are fatal. Wrap: go through one wall, come out the other side. Best scores are saved in this browser.</p>
    </div>
  </div>
  <div class="game">
    <div class="hud"><div>Score<b data-score>0</b></div><div class="best">Best<b data-best>0</b></div><div class="lvl">Level<b data-level>1</b></div></div>
    <div class="board">
      <canvas aria-label="Snake game board" role="img"></canvas>
      <div class="overlay"><h2>Ready?</h2><p></p><span class="badge" hidden>New best!</span><button type="button">Start</button></div>
    </div>
    <div class="game-acts"><button type="button" data-pause>Pause</button><button type="button" data-restart>Restart</button></div>
    <div class="pad" aria-label="Direction buttons">
      <button class="u" type="button" data-dir="0,-1" aria-label="Up">↑</button>
      <button class="l" type="button" data-dir="-1,0" aria-label="Left">←</button>
      <button class="d" type="button" data-dir="0,1" aria-label="Down">↓</button>
      <button class="r" type="button" data-dir="1,0" aria-label="Right">→</button>
    </div>
    <p class="sr" aria-live="polite" data-live></p>
  </div>
</div>
