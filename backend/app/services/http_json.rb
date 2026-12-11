require "net/http"

# Minimal JSON GET over Net::HTTP (stdlib), mapping HTTP failures to
# exceptions that controllers translate into API errors.
module HttpJson
  class Error < StandardError; end
  class NotFound < Error; end
  class RateLimited < Error; end
  class Unauthorized < Error; end

  TIMEOUT_SECONDS = 10
  # IOError covers EOFError (connection closed mid-response).
  NETWORK_ERRORS = [
    Timeout::Error, SocketError, SystemCallError, IOError, OpenSSL::SSL::SSLError, Zlib::Error,
    Net::ProtocolError, Net::HTTPBadResponse, Net::HTTPHeaderSyntaxError, JSON::ParserError
  ].freeze

  def self.get(url, params: {}, headers: {}, read_timeout: TIMEOUT_SECONDS)
    uri = URI(url)
    # Merge with any query already in the URL (e.g. Scryfall's prints_search_uri).
    uri.query = URI.encode_www_form(URI.decode_www_form(uri.query.to_s) + params.to_a) if params.any?
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https",
                               open_timeout: TIMEOUT_SECONDS, read_timeout:) do |http|
      http.get(uri.request_uri, headers)
    end
    parse(response, uri)
  rescue *NETWORK_ERRORS => e
    raise Error, "#{uri.host} request failed: #{e.class}"
  end

  def self.parse(response, uri)
    case response
    when Net::HTTPSuccess then JSON.parse(response.body)
    when Net::HTTPNotFound then raise NotFound, "#{uri.host} returned 404 for #{uri.path}"
    when Net::HTTPTooManyRequests then raise RateLimited, "#{uri.host} rate limit hit"
    when Net::HTTPUnauthorized, Net::HTTPForbidden then raise Unauthorized, "#{uri.host} rejected the credentials"
    else raise Error, "#{uri.host} returned #{response.code}"
    end
  end
  private_class_method :parse
end
