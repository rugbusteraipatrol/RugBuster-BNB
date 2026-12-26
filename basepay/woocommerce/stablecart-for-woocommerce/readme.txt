=== StableCart for WooCommerce ===
Contributors: ffurduj
Tags: crypto, usdc, stablecoin, payment gateway, base
Requires at least: 6.4
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.3.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Accept USDC on Base straight into your own wallet. Paste a wallet address, save, done. No account, no API keys, no custody, no fee on sales.

== Description ==

StableCart lets a WooCommerce shop take **USDC** (a dollar stablecoin) on the **Base** network. The buyer pays your wallet directly, in one blockchain transaction. StableCart never holds the money and cannot freeze, delay or reverse it.

**Setup takes one minute.** Paste your wallet address into the gateway settings and save. The plugin registers your shop with the StableCart service by itself: there is no account to open, no email to confirm, no API key to copy and no identity check. If you can receive USDC in a wallet, you can take payments.

**What the buyer sees.** At checkout they pick "USDC on Base" and land on a pay page with the exact amount and a QR code. They scan it with any wallet app on their phone, or pay from a browser wallet such as MetaMask or Coinbase Wallet. The page updates itself while the network confirms the payment, then sends them to your order-received page. The pay page speaks English and Serbian.

**What you see.** The order moves to *Processing* (or *Completed* for virtual goods) the moment the payment has enough confirmations, with a note linking the transaction on Basescan. If a buyer sends too little, the order goes *On hold* with a note saying how much arrived, and nothing is refunded automatically.

**Prices in any currency.** Your shop can be priced in EUR, GBP, RSD or anything else. The plugin converts the order total to US dollars at a daily market rate (or a rate you pin yourself) and the buyer pays that in USDC.

**Plans.** The free plan covers up to 20 paid orders and $1,000 in sales per calendar month. Pro is $12 for 30 days: unlimited orders, up to $25,000 in sales a month. Business is $99 for 30 days with no limit. Both are paid in USDC from the gateway settings with one click and switch on by themselves. A payment is never refused for being large: a shop that goes over its sales limit is told so and has 7 days to upgrade. There is no subscription to cancel. The gateway settings show how many orders you have used.

= How it stays safe =

* Every payment gets its own exact amount (for example 45.000173 USDC). That is how StableCart knows which order was paid without giving each order a new wallet.
* Payment notifications are signed (HMAC-SHA256). The plugin checks the signature against the raw request before touching an order.
* A payment only completes an order if it was quoted for that order's amount.
* Blockchain reorganisations are handled: a payment that disappears from the chain does not complete an order.

= External services =

This plugin relies on two external services. Both are listed below with what
they send, when, and links to their terms and privacy policy.

**1. StableCart (https://www.stablecart.org)** — the payment service this plugin is
a client of, operated by Fantom Studio. It watches the Base blockchain for the
USDC payments made to your own wallet and tells your shop when an order is paid.
Without it the plugin cannot work.

What is sent, and when:

* When you save the settings with a wallet address: your wallet address, your
  shop URL and a webhook secret generated on your site, to register the shop.
  The same data is sent again if you later change the wallet address.
* When a buyer opens the pay page: the order total converted to US dollars and
  an order reference (the order id plus a fragment of the order key). The
  buyer's browser also loads the checkout script from the service. No customer
  name, email or address is ever sent.
* When the settings page is opened: your merchant id, to read your plan and how
  many orders you have used.
* When you click "Upgrade to Pro": your merchant id, in the link that opens the
  payment page on the service.
* The service calls back to your site at `?wc-api=stablecart` to report a
  payment. That request is signed and verified before it is acted on.

Terms of service: https://www.stablecart.org/terms/ — Privacy policy:
https://www.stablecart.org/privacy/

**2. ExchangeRate-API (https://open.er-api.com)** — used only when your store
currency is not USD, to convert the order total to US dollars, because payments
are quoted in dollars. The plugin requests the public daily rate table once
every six hours and caches it; the request contains no data about your store,
your orders or your customers. Set a rate manually in the gateway settings if
you prefer the plugin never to contact it.

Terms: https://www.exchangerate-api.com/terms — Privacy policy:
https://www.exchangerate-api.com/privacy

The pay page also links each confirmed payment to **basescan.org**, a public
block explorer, so you and your buyer can verify the transaction. Nothing is
sent there by the plugin; it is a plain link.

== Installation ==

1. Install and activate the plugin.
2. Go to *WooCommerce → Settings → Payments → StableCart – USDC on Base*.
3. Paste the wallet address that should receive payments and click *Save changes*.
4. The page shows *Connected*. You are taking USDC.

Your shop must be reachable over https from the internet, so payment notifications can arrive. Sites on localhost or behind a password cannot connect.

== Frequently Asked Questions ==

= Do I need an account with StableCart? =

No. Saving a wallet address is the whole registration. Your shop proves it controls its own webhook address, and that is the only credential.

= Which wallets can buyers use? =

Any wallet that holds USDC on the Base network and can scan a QR code or connect to a website: MetaMask, Coinbase Wallet, Rabby, Trust Wallet, Rainbow, hardware wallets through their apps, and exchange withdrawals to Base.

= What does it cost? =

Nothing per sale. The buyer pays the Base network fee, usually well under a cent. The free plan covers up to 20 paid orders and $1,000 in sales per calendar month. Pro is $12 for 30 days: unlimited orders, up to $25,000 in sales a month. Business is $99 for 30 days with no limit. No plan takes a percentage.

= Can I refund? =

Refunds are a transfer from your wallet back to the buyer's address, which you make from your own wallet. The plugin does not move your money, so it cannot refund automatically. The buyer's address is in the order note.

= What if a buyer sends the wrong amount? =

If too little arrives the order goes on hold with a note of the amount received. If too much arrives (up to 10 % over) the order completes normally. Money always lands in your wallet either way.

= Does it work with the block checkout? =

Yes, both the classic shortcode checkout and the block-based checkout are supported. High-Performance Order Storage is supported as well.

== Changelog ==

= 0.3.0 =
* New Business plan, and monthly sales limits on Free and Pro. The settings page shows sales this month, and WooCommerce screens warn before a limit is reached.
* Tested with WordPress 7.2 and WooCommerce 11.4.

= 0.2.3 =
* Corrected the ExchangeRate-API privacy policy link.

= 0.2.2 =
* The service now lives at www.stablecart.org; the plugin talks to it there.

= 0.2.1 =
* Documented both external services in full, with terms and privacy links. Hardened webhook handling: every field from the event is validated and sanitized.

= 0.2.0 =
* Upgrade to Pro from the settings page, paid in USDC. Payments that arrive after the pay page expired are still matched for 24 hours.

= 0.1.0 =
* First release: USDC on Base gateway, one-minute self-registration, signed webhooks, currency conversion, block checkout support.
