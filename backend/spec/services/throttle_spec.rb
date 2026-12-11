require "rails_helper"

RSpec.describe Throttle do
  it "spaces consecutive calls by the minimum interval" do
    throttle = described_class.new(0.05)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    3.times { throttle.wait }
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
    expect(elapsed).to be >= 0.1
  end

  it "spaces calls coming from concurrent threads" do
    throttle = described_class.new(0.05)
    times = Queue.new
    Array.new(4) { Thread.new { throttle.wait; times << Process.clock_gettime(Process::CLOCK_MONOTONIC) } }.each(&:join)
    stamps = Array.new(4) { times.pop }.sort
    expect(stamps.each_cons(2).map { |a, b| b - a }).to all(be >= 0.045)
  end

  it "refuses callers that would wait longer than max_wait" do
    throttle = described_class.new(1.0, max_wait_seconds: 0.5)
    throttle.wait
    expect { throttle.wait }.to raise_error(HttpJson::RateLimited)
  end
end
