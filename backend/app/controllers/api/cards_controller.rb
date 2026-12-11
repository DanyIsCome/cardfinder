module Api
  class CardsController < ApplicationController
    # Scryfall autocomplete returns nothing below 2 characters.
    MIN_QUERY_LENGTH = 2
    MAX_QUERY_LENGTH = 100

    def autocomplete
      query = string_param(:q).strip.first(MAX_QUERY_LENGTH)
      names = query.length < MIN_QUERY_LENGTH ? [] : scryfall.autocomplete(query)
      render json: { data: names }
    end

    def show
      name = string_param(:name).strip.first(MAX_QUERY_LENGTH)
      raise ActionController::ParameterMissing, :name if name.empty?

      card = scryfall.card_named(name)
      render json: { data: CardSerializer.card(card, scryfall.paper_prints(card)) }
    end

    private

    def scryfall = ScryfallClient.new

    # Treats a missing param as empty and rejects arrays/hashes (?q[]=x).
    def string_param(key) = params[key].is_a?(String) ? params[key] : ""
  end
end
