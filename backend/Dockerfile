# One image for both stacks: compose.yaml runs it in development, compose.prod.yaml
# with RAILS_ENV=production. It still carries the dev tools (bin/ci needs them).
# git is needed by bundler-audit to fetch the advisory database (bin/ci).
FROM ruby:4.0-slim
RUN apt-get update -qq \
  && apt-get install -y --no-install-recommends build-essential libyaml-dev git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY Gemfile Gemfile.lock .ruby-version ./
# Frozen, like CI: fail if Gemfile.lock is out of date instead of rewriting it.
ENV BUNDLE_FROZEN=true
RUN bundle install
COPY . .
EXPOSE 3000
CMD ["bin/rails", "server", "-b", "0.0.0.0", "-p", "3000"]
