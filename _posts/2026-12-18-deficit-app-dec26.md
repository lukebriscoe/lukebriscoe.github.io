---
title: "🏃 The Deficit app, eight months on"
subtitle: "From calorie spreadsheet to training partner"
date: 2026-12-18 12:00:00 +0000
tags: [AI]
---
Back in April I wrote about <a href="/deficit-app/">building Deficit</a>, a little web app to replace the calorie spreadsheet I'd been wrestling with on my phone every day. I finished that post by saying I was desperately trying not to over-engineer it.

But guess what my friends. I over-engineered the sh*t out of it. But I think it's grown into something better because of it, so here's a quick update on the journey I’ve been on over the last 8 months.

Here's what it looks like now:

<style>
  .deficit-showcase {
    margin: 2rem -1rem;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .deficit-showcase::-webkit-scrollbar { display: none; }
  .deficit-showcase-inner {
    display: flex;
    gap: 0.75rem;
    padding: 0.5rem 1rem 1rem;
  }
  .deficit-screenshot {
    flex: 0 0 auto;
    width: 55vw;
    max-width: 180px;
    border-radius: 0.75rem;
    box-shadow: 0 8px 24px rgba(0,0,0,0.15);
    display: block;
  }
  @media (min-width: 769px) {
    .deficit-showcase { overflow-x: visible; margin: 2rem 0; }
    .deficit-showcase-inner {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1rem;
      padding: 0;
    }
    .deficit-screenshot { width: 100%; max-width: none; }
  }
</style>

<div class="deficit-showcase">
  <div class="deficit-showcase-inner">
    <img class="deficit-screenshot" src="/assets/img/deficit/2026-12/today.png" alt="Deficit — Today, with all four gym sessions done for the week" />
    <img class="deficit-screenshot" src="/assets/img/deficit/2026-12/train.png" alt="Deficit — Train on a rest day, showing the next session" />
    <img class="deficit-screenshot" src="/assets/img/deficit/2026-12/fuel.png" alt="Deficit — Fuel, with today's deficit, goal and macros" />
    <img class="deficit-screenshot" src="/assets/img/deficit/2026-12/nutrition.png" alt="Deficit — Progress, nutrition over the last seven days" />
  </div>
</div>

## 🔌 Food logging I never have to think about
The most annoying part of the original app was that I still had to type my calories in by hand every evening, even though MyFitnessPal already knew them. MyFitnessPal doesn't let new developers use its API any more, but it can sync everything into Apple Health. So every night an Apple Shortcut on my phone reads the day's calories and macros from Health and sends them to a tiny Cloudflare Worker, which writes them into Deficit. Complex? Yes. Do I hate Apple Shortcuts with a passion? Yes. Was it worth it? Course it was!

I had to over-engineer it a bit here because I gave myself the rule of *the app has to cost nothing to run*. That ruled out the more obvious options and made it more fiddly than it needed to be (building nested JSON by hand inside Apple Shortcuts is not an experience I'd recommend to anyone). But it works, and I haven't typed a calorie into Deficit since July.

## 🌅 Throwaway features
Over the summer I added a "Rise" tab. This was intended to be a morning check-in where I'd tap "I'm up", see today's gym session, log how I was feeling, and keep a streak going. It was the default screen for about two months.

Then I deleted it. I learned I didn't need an app to get me out of bed and motivate me, and I basically ignored it for 6 weeks out of the 8 it was live for. I needed one place that told me what I was doing today and how I was tracking. That's led to me building the the home screen as it appears now, and it's much simpler.

I think this is one of the biggest unlocks we’ve gained from building with AI. When a feature costs you an hour instead of a week, it's much easier to experiment and then just bin it without feeling like you've wasted a huge amount of time or money in the process, and it's been one of the biggest practical lessons for me through this process.

## 🏋️ Goodbye Hevy
The biggest change is that Deficit now tracks my training too, which was the "long-term vision" I'd set out to achieve back in April. I imported my full Hevy (a training app) history from a CSV export, so I didn't lose any of the progress I'd logged in that app previously, and I haven't opened Hevy since.

In the gym, each set shows what I lifted last time and suggests when to add weight to help with progressive overload. There's a rest timer, and it works offline so I can train in places where there's patchy signal. I can follow a pre-built programme, swap exercises around depending on which gym I'm using, save my own versions of workouts, and add things like my football training sessions alongside the lifting so it's all tracked in the week.

Food, training and body composition now all live in the same place, which is pretty much exactly what I was missing when I originally embarked on building the app.

## 🏅 Training for a half-marathon
I've just signed up for a half-marathon next year, so Deficit now has a training plan built in. It mixes runs, football, bike sessions and my usual gym training days.

My favourite bit is that it also adjusts based on my social activities. My weekends are mostly organised around football, and sometimes those dates move about so the matches can be shown on TV. When a weekend fixture changes, the plan automatically moves the affected sessions to fit around it. I can also move, edit or skip any session myself but having this done automatically makes my life that little bit easier, and increases the chances I'll actually train when I'm meant to. 

## 🔜 What's next
For now it's still mostly an app for one customer (me!) but for the ~40 of you that are using it, thank you for sticking with it and for all of your feedback so far. Next I'd like to make it work properly for the New Year’s resolution gang ahead of us hitting the gym floor full of new or renewed optimism. I'm thinking I'll build a short setup that asks what you're training for and how many days a week you can do, recommend a programme to meet those needs, and set calorie and macro targets. I'd also like workouts from my Apple Watch to sync automatically to save me one extra tap each day.

I’m fairly sure just logging things in the spreadsheet I originally had would have cost me less time than what I’ve spent building this but, you know, it’s all part of the fun. And at least I don’t need to manage that spreadsheet anymore 😎

<b><a href="https://mydeficit.app">Try out Deficit</a> and let me know your feedback! — <a href="mailto:hello@mydeficit.app">hello@mydeficit.app</a></b>