# Prvih 10 prodavnica — 23. 12. 2026

Cilj: **jedna** prava prodavnica koja proba StableCart. Šalje osoba, lično,
2–3 dnevno, preko kontakt stranice prodavnice.

Podaci su iz pretrage; sajtovi nisu otvarani uživo, jer ih mreža te sesije
blokira. Pre slanja otvori sajt i proveri tri stvari:

1. Radi li i prodaje li još uvek?
2. Prima li i dalje kripto kako piše dole?
3. Je li na WooCommerce-u? (Adrese proizvoda sa `/product/` su dobar znak;
   `/collections/` znači Shopify, a tamo plugin ne radi: preskoči.)

| # | Prodavnica | Prodaje | Šta prima (izvor) | WooCommerce? |
| --- | --- | --- | --- | --- |
| 1 | https://laptopwithlinux.com | Linux laptopove | BTC, ETH, SOL, USDT, USDC, XRP direktno, bez posrednika; rok 60 min (njihova stranica) | verovatno |
| 2 | https://bitaxe.de | male BTC majnere | USDC/USDT na Polygon, Arbitrum, Ethereum u svoj novčanik (njihova stranica) | nepoznato |
| 3 | https://poolpartynodes.com | kripto majice, opremu | kartice, PayPal, BTC preko MyCryptoCheckout (njihov sajt) | verovatno |
| 4 | https://yesmining.io | majnere | USDT i USDC preko Coinpal (njihov sajt) | verovatno |
| 5 | https://privatephoneshop.com | privatne telefone | BTC, BCH, Dash, Monero; 3% popusta za kripto (njihov FAQ) | nepoznato |
| 6 | https://millionminer.com | majnere | banka, BTC, USDT, USDC (star podatak) | nepoznato |
| 7 | https://heliummart.com | Helium opremu | kripto, uz fakturu (njihov blog) | nepoznato |
| 8 | https://bt-miners.com | majnere | BTC, USDT, banka (njihov sajt) | nepoznato |
| 9 | https://www.zeroconfs.com | kripto majice, poklone | Coinbase Commerce (VEOMA star podatak) | nepoznato |
| 10 | https://cryptogoodies.shop | kripto majice | kartice, PayPal, BTC (posredan podatak) | nepoznato |

Izostavljeno: Apexto Mining (pretraga prijavljuje različite adrese novčanika na
njihovim stranicama), BijouxNYC Direct, W Hamond i dYdX merch (adrese sa
`/pages/`, izgleda Shopify).

## Poruke

### 1. Laptop with Linux

Subject: USDC orders at Laptop with Linux

> Hi,
>
> I saw that you take crypto directly, without a payment processor, and that
> buyers have 60 minutes to pay. How do you match a USDC payment to its order
> today: by hand, or automatically?
>
> I ask because I built StableCart, a free WooCommerce plugin for exactly that.
> The buyer pays USDC on Base straight to your own wallet, and the order is
> marked as paid by itself. We never hold the money and take no cut.
>
> If your shop runs on WooCommerce, I would be glad to set it up with you for
> free, in exchange for your honest opinion:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 2. bitaxe.de

Subject: USDC on Base for bitaxe.de

> Hi,
>
> I like that your USDC payments go straight to your own wallet, with no
> provider in between. I noticed you list Polygon, Arbitrum and Ethereum, but
> not Base. Do customers ever ask for it?
>
> I built StableCart, a WooCommerce plugin that works the way you already do:
> USDC on Base, directly to your wallet, and it marks the order as paid by
> itself. Prices in euros are converted automatically.
>
> Does your shop run on WooCommerce? If so, I will help you set it up for free.
> I am looking for a first shop that will tell me what is missing.
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 3. Pool Party Nodes

Subject: Stablecoin payments at Pool Party Nodes

> Hi,
>
> I saw you take BTC on-chain next to cards and PayPal. Do buyers ever ask to
> pay with a stablecoin instead?
>
> I built StableCart, a WooCommerce plugin for USDC on Base. It goes straight to
> your own wallet, network fees are usually under a cent, and a $30 shirt is
> still worth $30 when it arrives. It can sit next to what you already use.
>
> It is free for 20 orders a month. I am looking for a first shop to try it, and
> I will set it up with you at no cost:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 4. Yesmining

Subject: USDC directly to your wallet

> Hi,
>
> I saw that you take USDT and USDC online through Coinpal. Are you happy with
> it, or would you prefer the USDC to land directly in your own wallet?
>
> I built StableCart, a WooCommerce plugin that does that on Base. There is no
> processor in between and no percentage of the sale, which matters most on
> large orders like yours.
>
> If you are open to it, we could test it on one small item first. I will help
> with the setup for free:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 5. Private Phone Shop

Subject: A dollar-stable option next to BTC and Monero

> Hi,
>
> I read in your FAQ that you take Bitcoin, Bitcoin Cash, Dash and Monero, with
> a 3% discount. Is there a reason you left out stablecoins, or has it just not
> come up?
>
> I built StableCart, a WooCommerce plugin for USDC on Base, paid straight to
> your own wallet. You open no account, and it never sends us the customer's
> name, email or address. To be upfront: USDC payments are visible on a public
> blockchain, so it does not replace Monero for privacy.
>
> If your shop is on WooCommerce and you are curious, I will help you set it up
> for free: https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 6. MillionMiner

Subject: Question about USDC payments at MillionMiner

> Hi,
>
> I saw that you accept USDC next to bank transfer. When a customer pays in
> USDC, does someone on your team confirm it by hand?
>
> I built StableCart, a WooCommerce plugin that does this automatically: the
> USDC goes on Base straight to your wallet, and the order is marked as paid
> with a link to the transaction. No percentage of the sale.
>
> Does your shop run on WooCommerce? If it does, I would gladly set it up with
> you for free, starting with one product:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 7. HeliumMart

Subject: Crypto payments at HeliumMart

> Hi,
>
> I read your post about taking crypto while still invoicing and accounting for
> every purchase. How much manual work is that for you per order?
>
> I built StableCart, a WooCommerce plugin for USDC on Base. The money goes to
> your own wallet, the order updates by itself, and each order gets a note with
> a link to its transaction, which should help with the bookkeeping.
>
> If you are on WooCommerce, I will set it up with you for free. I would really
> value your opinion on the accounting side:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 8. BT-Miners

Subject: Adding USDC next to BTC and USDT

> Hi,
>
> I saw that you take BTC and USDT. Do customers ask to pay in USDC as well?
>
> I built StableCart, a WooCommerce plugin for USDC on Base. It is paid directly
> to your wallet, takes no percentage of the sale, and marks the order as paid
> by itself.
>
> If your shop runs on WooCommerce, I can help you try it on one product, free
> of charge: https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 9. Zeroconfs

Pošalji samo ako na sajtu i dalje piše Coinbase Commerce.

Subject: Still using Coinbase Commerce?

> Hi,
>
> Your site says you take crypto through Coinbase Commerce. Is it still working
> well for you? WooCommerce's own documentation now says its Coinbase Commerce
> extension will no longer be updated.
>
> If you are on WooCommerce and looking for a replacement, I built StableCart:
> USDC on Base, straight to your own wallet, no account needed and no cut of
> the sale. It takes USDC only, not Bitcoin.
>
> I will help you switch for free, in exchange for honest feedback:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

### 10. Crypto Goodies

Subject: Letting crypto fans pay in crypto

> Hi,
>
> Your customers are crypto people, so I am curious: how many of them actually
> pay with crypto rather than a card?
>
> I built StableCart, a WooCommerce plugin for USDC on Base. The buyer scans a
> QR code, the money goes straight to your wallet, and there is no cut of the
> sale. Free for 20 orders a month.
>
> If your shop runs on WooCommerce, I will set it up with you for free. I am
> looking for a first shop to try it:
> https://wordpress.org/plugins/stablecart-for-woocommerce/
>
> Fedja
> hello@stablecart.org

## Praćenje

| # | Poslato | Odgovor |
| --- | --- | --- |
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |
| 6 | | |
| 7 | | |
| 8 | | |
| 9 | | |
| 10 | | |

Ako nema odgovora za 7 dana: jedna kratka poruka, pa stop. Ko kaže "ne", briše se.
