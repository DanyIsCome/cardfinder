module FixtureHelpers
  SCRYFALL_ID = "11111111-2222-3333-4444-555555555555".freeze

  def fixture(name) = Rails.root.join("spec/fixtures/#{name}.json").read

  def json_response(name) = { status: 200, body: fixture(name), headers: { "Content-Type" => "application/json" } }

  def with_cardtrader_token(token = "test-token")
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with("CARDTRADER_API_TOKEN").and_return(token)
  end

  def with_memory_cache
    allow(Rails).to receive(:cache).and_return(ActiveSupport::Cache::MemoryStore.new)
  end
end
