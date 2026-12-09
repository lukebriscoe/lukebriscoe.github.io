# lukebriscoe.com

Personal site and blog, built with Jekyll and hosted on GitHub Pages. Pushing to `main` publishes it.

## Writing a post

1. Create a file in `_posts/` named `YYYY-MM-DD-short-title.md` (or run `bundle exec jekyll post "Short title"`).
2. Add front matter, then write in Markdown underneath:

   ```yaml
   ---
   title: "📝 Writing with AI"   # a leading emoji is used on cards and in lists
   subtitle: One line shown under the title (optional)
   date: 2026-08-28 16:30:00 +0100
   tags: [AI]                    # optional; one or more, e.g. [Talks, Reliability]
   ---
   ```

3. Put images in `assets/img/` and reference them as `/assets/img/name.png`.
4. Push to `main`. The homepage, blog list, post count, reading times and next/previous links all update themselves.

## Editing other content

| What | Where |
|---|---|
| Homepage headline and intro | `index.md` |
| About text, "Now" and "Previously" | `about.md` |
| Talks & workshops | `_data/talks.yml` |
| Things I've built | `_data/projects.yml` |
| When I'm not on call | `_data/interests.yml` |
| Name, role, email, links | `_config.yml` (`author:`) |
| Colours, fonts, layout | `assets/css/site.css` |

## Running locally

```sh
bundle install
bundle exec jekyll serve --livereload   # http://127.0.0.1:4000
```

The Gemfile uses the `github-pages` gem, so local builds match what GitHub Pages runs.
