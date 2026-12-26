<?php
/**
 * What the shop's plan allows, in words, and a heads-up before it runs out.
 *
 * @package StableCart
 */

defined( 'ABSPATH' ) || exit;

class StableCart_Plan {

	const NOTICE_TRANSIENT = 'stablecart_volume_notice';

	public static function init() {
		add_action( 'admin_notices', array( __CLASS__, 'render_admin_notice' ) );
	}

	/** Monthly sales against the plan's limit; empty when the plan has none. */
	public static function volume_text( $view ) {
		$volume = self::volume( $view );
		if ( ! $volume ) {
			return '';
		}
		return sprintf(
			/* translators: 1: sales this month in USD, 2: monthly limit in USD */
			__( 'Sales this month: $%1$s of $%2$s.', 'stablecart-for-woocommerce' ),
			number_format_i18n( (float) $volume['usedUsd'], 2 ),
			number_format_i18n( (float) $volume['limitUsd'] )
		);
	}

	/** What a shop near or over its limit needs to know; empty when all is well. */
	public static function warning_text( $view ) {
		$volume = self::volume( $view );
		$state  = $volume && isset( $volume['state'] ) ? $volume['state'] : 'ok';
		if ( 'warning' === $state ) {
			return __( 'You are close to the monthly sales limit of your StableCart plan. Payments keep working; upgrade when it suits you.', 'stablecart-for-woocommerce' );
		}
		if ( 'grace' === $state && ! empty( $volume['pausesAt'] ) ) {
			return sprintf(
				/* translators: %s: date */
				__( 'You are over the monthly sales limit of your StableCart plan. Payments keep working until %s. Upgrade before then to keep taking USDC.', 'stablecart-for-woocommerce' ),
				wp_date( get_option( 'date_format' ), strtotime( (string) $volume['pausesAt'] ) )
			);
		}
		if ( 'blocked' === $state ) {
			return __( 'You are over the monthly sales limit of your StableCart plan, so buyers see USDC as unavailable. Upgrade to switch it back on now, or it resumes next month.', 'stablecart-for-woocommerce' );
		}
		return '';
	}

	/** The plan that lifts the limit: Pro for a free shop, Business for one on Pro. */
	public static function next_plan( $view ) {
		$upgrade = isset( $view['upgrade'] ) && is_array( $view['upgrade'] ) ? $view['upgrade'] : array();
		$volume  = self::volume( $view );
		$is_free = ! isset( $view['plan'] ) || 'free' === $view['plan'];
		// More than Pro allows already: sending the shop to Pro would sell it the wrong plan.
		$past_pro = $volume && ! empty( $upgrade['business'] ) && ! empty( $upgrade['volumeLimitUsd'] ) && (float) $volume['usedUsd'] > (float) $upgrade['volumeLimitUsd'];
		if ( $is_free && ! $past_pro ) {
			return array( 'Pro', $upgrade );
		}
		return array( 'Business', isset( $upgrade['business'] ) ? $upgrade['business'] : array() );
	}

	public static function upgrade_link( $view, $css_class = '' ) {
		list( $name, $offer ) = self::next_plan( $view );
		if ( empty( $offer['url'] ) || empty( $offer['priceUsd'] ) ) {
			return '';
		}
		return '<a class="' . esc_attr( $css_class ) . '" href="' . esc_url( $offer['url'] ) . '" target="_blank" rel="noopener">' . esc_html( sprintf(
			/* translators: 1: plan name, 2: price in USD */
			__( 'Upgrade to %1$s — $%2$s for 30 days', 'stablecart-for-woocommerce' ),
			$name,
			$offer['priceUsd']
		) ) . '</a>';
	}

	/**
	 * Shown on WooCommerce screens only, and looked up at most once an hour, so a
	 * slow or unreachable service cannot slow the admin down on every page.
	 */
	public static function render_admin_notice() {
		if ( ! current_user_can( 'manage_woocommerce' ) || ! StableCart_API::is_connected() ) {
			return;
		}
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ( false === strpos( $screen->id, 'woocommerce' ) && false === strpos( $screen->id, 'shop_order' ) ) ) {
			return;
		}
		// The settings page of the gateway already says it.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only check of which screen this is.
		if ( isset( $_GET['section'] ) && 'stablecart' === sanitize_key( wp_unslash( $_GET['section'] ) ) ) {
			return;
		}
		$view = get_transient( self::NOTICE_TRANSIENT );
		if ( ! is_array( $view ) ) {
			$view = StableCart_API::merchant_view();
			$view = is_array( $view ) ? $view : array();
			set_transient( self::NOTICE_TRANSIENT, $view, HOUR_IN_SECONDS );
		}
		$text = self::warning_text( $view );
		if ( '' === $text ) {
			return;
		}
		echo '<div class="notice notice-warning"><p>' . esc_html( $text ) . ' ' . wp_kses_post( self::upgrade_link( $view ) ) . '</p></div>';
	}

	private static function volume( $view ) {
		return is_array( $view ) && isset( $view['usage']['volume']['usedUsd'], $view['usage']['volume']['limitUsd'] ) ? $view['usage']['volume'] : null;
	}
}
