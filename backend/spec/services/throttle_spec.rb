require "rails_helper"

RSpec.describe Throttle do
  it "spaces consecutive calls by the minimum interval" do
    throttle = described_class.new(0.05)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    3.times { throttle.wait }
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
    expect(elapsed).to be >= 0.1
  end

  # The clock is frozen and sleep is recorded instead of slept: the test checks the slots each
  # thread reserves, not when the OS wakes it up (a late wake-up made the old version flaky).
  it "gives concurrent threads consecutive slots" do
    throttle = described_class.new(0.05)
    allow(Process).to receive(:clock_gettime).and_return(100.0)
    delays = Queue.new
    allow(throttle).to receive(:sleep) { |seconds| delays << seconds }

    Array.new(4) { Thread.new { throttle.wait } }.each(&:join)

    # The first thread goes at once (no sleep), the others wait one interval more each.
    recorded = Array.new(delays.size) { delays.pop }.sort
    expect(recorded).to match([ be_within(1e-9).of(0.05), be_within(1e-9).of(0.10), be_within(1e-9).of(0.15) ])
  end

  it "refuses callers that would wait longer than max_wait" do
    throttle = described_class.new(1.0, max_wait_seconds: 0.5)
    throttle.wait
    expect { throttle.wait }.to raise_error(HttpJson::RateLimited)
  end
end
