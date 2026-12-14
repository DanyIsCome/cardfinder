module Api
  class CardtraderPricesController < ApplicationController
    UUID_FORMAT = /\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/
    # CardTrader language codes: "en", "it", "zh-CN"…
    LANGUAGE_FORMAT = /\A[a-z]{2}(-[A-Za-z]{2})?\z/

    def show
      scryfall_id = params[:scryfall_id].to_s.downcase
      return render_error(:bad_request, "Invalid Scryfall id.", :bad_request) unless scryfall_id.match?(UUID_FORMAT)

      language = params[:language].presence
      return render_error(:bad_request, "Invalid language.", :bad_request) if language && !language.to_s.match?(LANGUAGE_FORMAT)

      cardtrader = CardtraderClient.new
      # The set code comes from Scryfall, not from the client, so it can be trusted.
      set_code = ScryfallClient.new.card(scryfall_id).fetch("set")
      blueprint_id = cardtrader.blueprint_id_for(scryfall_id:, set_code:)
      # Not on CardTrader is an expected answer, not an error: data is null.
      return render json: { data: nil } unless blueprint_id

      render json: {
        data: {
          blueprint_id:,
          url: "https://www.cardtrader.com/cards/#{blueprint_id}",
          **OfferSummary.call(cardtrader.products(blueprint_id), language:)
        }
      }
    end
  end
end
