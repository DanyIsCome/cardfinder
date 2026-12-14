# Spaces calls to an upstream API by a minimum interval. Each caller reserves
# the next free slot under the lock and sleeps outside it, so waiting callers
# do not block each other. A caller that would wait longer than max_wait gets
# HttpJson::RateLimited (a 503 for the client) instead of tying up a thread.
#
# Known limit: in-process, so the limit holds for one Puma process only.
# With several processes or hosts, move it to a shared store (e.g. Redis).
class Throttle
  def initialize(min_interval_seconds, max_wait_seconds: 5)
    @min_interval = min_interval_seconds
    @max_wait = max_wait_seconds
    @mutex = Mutex.new
    @next_slot = 0.0
  end

  def wait
    delay = reserve_slot
    sleep(delay) if delay.positive?
  end

  private

  def reserve_slot
    @mutex.synchronize do
      now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      slot = [ @next_slot, now ].max
      delay = slot - now
      raise HttpJson::RateLimited, "Throttle queue full (#{delay.round(1)}s wait)" if delay > @max_wait

      @next_slot = slot + @min_interval
      delay
    end
  end
end
