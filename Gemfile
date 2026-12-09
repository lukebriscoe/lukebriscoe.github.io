source "https://rubygems.org"

# Build with exactly what GitHub Pages runs in production (Jekyll and its plugin versions).
# Run locally with:  bundle exec jekyll serve
gem "github-pages", group: :jekyll_plugins

group :jekyll_plugins do
  gem "jekyll-feed"
  gem "jekyll-sitemap"
  gem "jekyll-compose" # `bundle exec jekyll post "Title"` creates a new post
end

gem "webrick", "~> 1.8" # needed for `jekyll serve` on Ruby 3+

# Windows support
gem "tzinfo-data", platforms: [:mingw, :mswin, :x64_mingw, :jruby]
gem "wdm", "~> 0.1", platforms: [:mingw, :mswin, :x64_mingw]
