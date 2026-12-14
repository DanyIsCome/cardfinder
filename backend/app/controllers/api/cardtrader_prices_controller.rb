module Api
  class CardtraderPricesController < ApplicationController
    UUID_FORMAT = /\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/
    # CardTrader language codes: "en", "it", "zh-CN"…
    LANGUAGE_FORMAT = /\A[a-z]{2}(-[A-Za-z]{2})?\z/

    before_action :validate_scryfall_id

    def show
      language = params[:language].presence
      return render_error(:bad_request, "Invalid language.", :bad_request) if language && !language.to_s.match?(LANGUAGE_FORMAT)

      with_blueprint do |cardtrader, blueprint_id|
        { blueprint_id:, url: url_for_blueprint(blueprint_id), **OfferSummary.call(cardtrader.products(blueprint_id), language:) }
      end
    end

    # Only the cheapest offer, cached for an hour: what the printings table needs for every printing.
    def cheapest
      with_blueprint do |cardtrader, blueprint_id|
        { url: url_for_blueprint(blueprint_id), **cardtrader.cheapest_offer(blueprint_id) }
      end
    end

    private

    def validate_scryfall_id
      render_error(:bad_request, "Invalid Scryfall id.", :bad_request) unless scryfall_id.match?(UUID_FORMAT)
    end

    def scryfall_id = params[:scryfall_id].to_s.downcase

    def url_for_blueprint(blueprint_id) = "https://www.cardtrader.com/cards/#{blueprint_id}"

    # Renders the block's result as data, or data: null when the printing is not on CardTrader
    # (an expected answer, not an error).
    def with_blueprint
      cardtrader = CardtraderClient.new
      # The matching keys come from Scryfall, not from the client, so they can be trusted.
      card = ScryfallClient.new.card(scryfall_id)
      blueprint_id = cardtrader.blueprint_id_for(
        scryfall_id:, set_code: card.fetch("set"), cardmarket_id: card["cardmarket_id"],
        collector_number: card["collector_number"], name: card["name"]
      )
      render json: { data: blueprint_id && yield(cardtrader, blueprint_id) }
    end
  end
end
