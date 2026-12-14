Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    get "cards/autocomplete", to: "cards#autocomplete"
    get "cards", to: "cards#show"
    get "prints/:scryfall_id/cardtrader", to: "cardtrader_prices#show", as: :cardtrader_prices
    get "prints/:scryfall_id/cardtrader/cheapest", to: "cardtrader_prices#cheapest", as: :cardtrader_cheapest
  end
end
