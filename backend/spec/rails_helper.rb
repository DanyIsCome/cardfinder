require "spec_helper"
ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
abort("The Rails environment is running in production mode!") if Rails.env.production?
require "rspec/rails"
require "webmock/rspec"

# No test may reach a real API: every upstream call must be stubbed.
WebMock.disable_net_connect!

Rails.root.glob("spec/support/**/*.rb").each { |file| require file }

RSpec.configure do |config|
  config.include ActiveSupport::Testing::TimeHelpers
  config.use_active_record = false
  config.filter_rails_from_backtrace!
  config.infer_spec_type_from_file_location!
  config.include FixtureHelpers

  # Throttles are covered by their own spec; elsewhere they would only slow tests down.
  config.before do
    allow(ScryfallClient::THROTTLE).to receive(:wait)
    allow(CardtraderClient::PRODUCTS_THROTTLE).to receive(:wait)
  end
end
