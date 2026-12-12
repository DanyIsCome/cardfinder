# Condenses CardTrader listings into minimum prices per condition/finish and
# per language, optionally for one language only. Sellers on vacation and graded copies are left out.
module OfferSummary
  CONDITIONS = [ "Mint", "Near Mint", "Slightly Played", "Moderately Played", "Played", "Heavily Played", "Poor" ].freeze

  # With a language, everything but the language list is limited to it: the
  # list keeps every language so the user can switch to another one.
  def self.call(products, language: nil)
    offers = products.reject { |p| p["on_vacation"] || p["graded"] }.filter_map { |p| normalize(p) }
    selected = language ? offers.select { |o| o[:language] == language } : offers
    {
      currency: offers.first&.fetch(:currency),
      offers_count: selected.size,
      cheapest: selected.min_by { |o| o[:price_cents] }&.except(:currency),
      by_condition: by_condition(selected),
      by_language: by_language(offers)
    }
  end

  # Returns nil for a listing without a price, so one malformed listing
  # cannot break the whole summary.
  def self.normalize(product)
    price_cents = product.dig("price", "cents") || product["price_cents"]
    return nil unless price_cents.is_a?(Integer)

    props = product["properties_hash"] || {}
    {
      price_cents:,
      currency: product.dig("price", "currency") || product["price_currency"],
      condition: props["condition"],
      language: props["mtg_language"],
      foil: props["mtg_foil"] == true,
      quantity: product["quantity"]
    }
  end

  def self.by_condition(offers)
    offers.group_by { |o| [ o[:condition], o[:foil] ] }
          .map { |(condition, foil), group| { condition:, foil:, **min_and_count(group) } }
          .sort_by { |row| [ CONDITIONS.index(row[:condition]) || CONDITIONS.size, row[:foil] ? 1 : 0 ] }
  end

  def self.by_language(offers)
    offers.group_by { |o| o[:language] }
          .map { |language, group| { language:, **min_and_count(group) } }
          .sort_by { |row| row[:min_price_cents] }
  end

  def self.min_and_count(group)
    { min_price_cents: group.map { |o| o[:price_cents] }.min, offers: group.size }
  end

  private_class_method :normalize, :by_condition, :by_language, :min_and_count
end
