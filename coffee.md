---
title: Coffee
permalink: /coffee/
layout: default
section: coffee
description: I love coffee and keep track of every new batch of beans I buy. Here's what I've been drinking, rated on a scale of one to five cups.
---
<div class="wrap cf" data-coffee>
  <div class="ph">
    <div class="kicker">Side project</div>
    <h1>Coffee<span class="hl">.</span></h1>
    <p class="lede">I love coffee and keep track of every new batch of beans I buy. Here's what I've been drinking, rated on a scale of one to five cups.</p>
  </div>

  <div class="cf-owner" data-owner hidden>
    <button class="btn" type="button" data-add>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="3.5"/></svg>
      Add new coffee
    </button>
    <button class="btn ghost" type="button" data-add-manual>Add without a photo</button>
    <input type="file" accept="image/*" capture="environment" data-file hidden>
  </div>

  <div class="cf-stats" data-stats aria-live="polite"></div>

  <div class="tools">
    <label class="search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <span class="sr">Search coffees</span>
      <input type="search" placeholder="Search country, farm, roaster, notes…" data-q>
    </label>
    <div class="filters" role="group" aria-label="Filter by rating" data-filters>
      <button class="filter" type="button" data-f="all" aria-pressed="true">All</button>
      <button class="filter" type="button" data-f="loved" aria-pressed="false">Loved</button>
      <button class="filter" type="button" data-f="fine" aria-pressed="false">Fine</button>
      <button class="filter" type="button" data-f="no" aria-pressed="false">Not for me</button>
      <button class="filter" type="button" data-f="unrated" aria-pressed="false" hidden>To rate</button>
    </div>
  </div>
  <p class="count" data-count></p>

  <div class="cf-list" data-list>
    <p class="empty">Loading coffees…</p>
  </div>

  <p class="cf-auth" data-auth hidden><button type="button" data-signin>Sign in</button><span data-who></span></p>
</div>

<dialog class="cf-dialog" data-dialog>
  <form method="dialog" data-form>
    <div class="cf-dhead">
      <h2 data-dtitle>New coffee</h2>
      <button class="cf-x" type="submit" value="cancel" aria-label="Close" formnovalidate>×</button>
    </div>
    <div class="cf-reading" data-reading hidden><span class="cf-spin" aria-hidden="true"></span><span data-reading-text>Reading the label…</span></div>
    <img class="cf-preview" data-preview alt="" hidden>
    <div class="cf-before" data-before aria-live="polite" hidden></div>
    <div class="cf-rate">
      <span class="lbl">Rating</span>
      <div class="cups big" data-form-cups></div>
    </div>
    <div class="cf-grid">
      <label>Roaster<input name="roaster" maxlength="120"></label>
      <label>Received<input name="received" type="month"></label>
      <label>Country<input name="country" maxlength="80"></label>
      <label>Coffee name<input name="name" maxlength="160"></label>
      <label>Region<input name="region" maxlength="160"></label>
      <label>Producer<input name="producer" maxlength="160"></label>
      <label>Process<input name="process" maxlength="80"></label>
      <label>Variety<input name="variety" maxlength="160"></label>
      <label>Altitude<input name="altitude" maxlength="60"></label>
      <div class="wide cf-roastfield">
        <label>Roast<input name="roast" maxlength="40" placeholder="e.g. Medium"></label>
        <div class="beans big" role="group" aria-label="Roast level" data-form-beans></div>
        <input type="hidden" name="roastLevel">
      </div>
      <label class="wide">Tasting notes<input name="tastingNotes" maxlength="300" placeholder="e.g. Plum, milk chocolate, black tea"></label>
      <label class="wide">My notes<textarea name="notes" rows="2" maxlength="500"></textarea></label>
      <label class="wide cf-fav"><input type="checkbox" name="favourite"> All-time favourite</label>
    </div>
    <p class="cf-err" data-err hidden></p>
    <div class="cf-dfoot">
      <button class="cf-del" type="button" data-delete hidden>Delete</button>
      <button class="btn ghost" type="submit" value="cancel" formnovalidate>Cancel</button>
      <button class="btn" type="submit" value="save" data-save>Save</button>
    </div>
  </form>
</dialog>

<script type="module" src="/assets/js/coffee.js?v={{ site.time | date: '%s' }}"></script>
