# Read-only client for the CardTrader API v2 (https://api.cardtrader.com/api/v2).
# The personal token stays on the server: it is read from the environment
# and never returned to the browser.
class CardtraderClient
  BASE_URL = "https://api.cardtrader.com/api/v2".freeze
  MAGIC_GAME_ID = 1
  # Expansions and blueprints are catalog data: they rarely change.
  CATALOG_TTL = 24.hours
  # Offers move quickly, but /marketplace/products allows only 1 request/second
  # (spaced at 1.1 s to leave a margin for network jitter).
  OFFERS_TTL = 10.minutes
  # The printings table only needs the cheapest offer of each printing, and loading it for every
  # printing costs one request per second. Kept for an hour, so reopening a card is fast.
  CHEAPEST_TTL = 1.hour
  PRODUCTS_THROTTLE = Throttle.new(1.1)
  # Blueprint exports of large expansions are several MB.
  EXPORT_TIMEOUT_SECONDS = 30

  class NotConfigured < StandardError; end

  def initialize(token: ENV["CARDTRADER_API_TOKEN"], throttle: PRODUCTS_THROTTLE)
    raise NotConfigured, "CARDTRADER_API_TOKEN is not set" if token.blank?

    @headers = { "Authorization" => "Bearer #{token}", "Accept" => "application/json" }
    @throttle = throttle
  end

  # Most blueprints carry the scryfall_id of the printing they represent, so the match is exact.
  # Some have scryfall_id: null (e.g. Arcane Signet, Commander Masters #367): those are found by
  # their Cardmarket id, then by collector number and name. Each key is tried in every candidate
  # expansion before the next, weaker key.
  def blueprint_id_for(scryfall_id:, set_code:, cardmarket_id: nil, collector_number: nil, name: nil)
    keys = { scryfall: scryfall_id, cardmarket: cardmarket_id, number: number_key(collector_number, name) }
    expansion_ids = candidate_expansions(set_code).map { |expansion| expansion.fetch("id") }
    # Loaded only when a key reaches that expansion: a scryfall_id match in the first one loads nothing else.
    indexes = Hash.new { |memo, id| memo[id] = blueprint_index(id) }
    keys.each do |kind, key|
      next if key.blank?

      expansion_ids.each do |id|
        found = indexes[id][kind][key]
        return found if found
      end
    end
    nil
  end

  # Current marketplace listings for one blueprint.
  def products(blueprint_id)
    cached("products/#{blueprint_id}", OFFERS_TTL) do
      @throttle.wait
      listings = get("/marketplace/products", { blueprint_id: })
      # Listings come grouped by blueprint id; anything else means no listings.
      listings.is_a?(Hash) ? Array(listings[blueprint_id.to_s]) : []
    end
  end

  # Cheapest offer (any language) and its currency, kept longer than the full listings.
  def cheapest_offer(blueprint_id)
    cached("cheapest/#{blueprint_id}", CHEAPEST_TTL) do
      OfferSummary.call(products(blueprint_id)).slice(:currency, :cheapest)
    end
  end

  private

  # CardTrader splits some Scryfall sets into several expansions that share the
  # set code as a suffix: "cmr" (main set), "dcmr" (commander decks),
  # "ccmr" (collectors), "pcmr" (promos). Exact match first.
  def candidate_expansions(set_code)
    code = set_code.downcase
    magic_expansions
      .select { |exp| exp["code"].to_s.downcase.end_with?(code) }
      .sort_by { |exp| exp["code"].to_s.length }
  end

  def magic_expansions
    cached("expansions", CATALOG_TTL) do
      json_array(get("/expansions")).select { |exp| exp["game_id"] == MAGIC_GAME_ID }
    end
  end

  # Only the lookup maps are cached, not whole blueprints, to keep large expansions small in memory.
  def blueprint_index(expansion_id)
    cached("blueprint_index/#{expansion_id}", CATALOG_TTL) do
      blueprints = json_array(get("/blueprints/export", { expansion_id: }, read_timeout: EXPORT_TIMEOUT_SECONDS))
      {
        scryfall: blueprints.select { |bp| bp["scryfall_id"].present? }.to_h { |bp| [ bp["scryfall_id"], bp["id"] ] },
        cardmarket: blueprints.flat_map { |bp| Array(bp["card_market_ids"]).map { |cm_id| [ cm_id, bp["id"] ] } }.to_h,
        number: blueprints.to_h { |bp| [ number_key(bp.dig("fixed_properties", "collector_number"), bp["name"]), bp["id"] ] }.except(nil)
      }
    end
  end

  # "367|arcane signet". Leading zeros are dropped ("001" = "1": CardTrader pads some sets) and
  # double-faced cards go by their front face, as CardTrader names them.
  def number_key(collector_number, name)
    return if collector_number.blank? || name.blank?

    "#{collector_number.to_s.sub(/\A0+(?=.)/, "")}|#{name.split(" // ").first.strip.downcase}"
  end

  def get(path, params = {}, read_timeout: HttpJson::TIMEOUT_SECONDS)
    HttpJson.get("#{BASE_URL}#{path}", params:, headers: @headers, read_timeout:)
  rescue HttpJson::NotFound
    # A 404 here is an upstream problem, not a missing card.
    raise HttpJson::Error, "CardTrader returned 404 for #{path}"
  end

  def json_array(data)
    data.is_a?(Array) ? data : raise(HttpJson::Error, "Unexpected CardTrader response shape")
  end

  def cached(key, ttl, &)
    Rails.cache.fetch("cardtrader/#{key}", expires_in: ttl, &)
  end
end
