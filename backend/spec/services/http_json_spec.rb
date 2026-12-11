require "rails_helper"

RSpec.describe HttpJson do
  let(:url) { "https://api.example.com/search" }

  it "keeps the query already in the URL when adding params" do
    stub = stub_request(:get, url).with(query: { q: "kept", page: "2" }).to_return(status: 200, body: "{}")

    described_class.get("#{url}?q=kept", params: { page: 2 })

    expect(stub).to have_been_requested
  end

  it "maps a connection closed mid-response to HttpJson::Error" do
    stub_request(:get, url).to_raise(EOFError)
    expect { described_class.get(url) }.to raise_error(HttpJson::Error)
  end

  it "maps a malformed JSON body to HttpJson::Error" do
    stub_request(:get, url).to_return(status: 200, body: "<html>oops</html>")
    expect { described_class.get(url) }.to raise_error(HttpJson::Error)
  end

  it "maps 403 to Unauthorized and 500 to a generic error" do
    stub_request(:get, url).to_return(status: 403)
    expect { described_class.get(url) }.to raise_error(HttpJson::Unauthorized)

    stub_request(:get, url).to_return(status: 500)
    expect { described_class.get(url) }.to raise_error(HttpJson::Error, /500/)
  end
end
