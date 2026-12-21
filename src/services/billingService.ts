import { registerPlugin, Capacitor } from '@capacitor/core';

export interface ProStatusResult {
  isPro: boolean;
  isSubscription?: boolean;
  orderId?: string;
  purchaseToken?: string;
  productId?: string;
  ownedAddons?: string[];
  error?: string;
  isMock?: boolean;
}

export interface PurchaseResult {
  success: boolean;
  isPro: boolean;
  productId?: string;
  canceled?: boolean;
  orderId?: string;
  purchaseToken?: string;
  message?: string;
}

export type AddonCategory = 'sparks' | 'pack' | 'report';

export interface AddonProduct {
  id: string;
  category: AddonCategory;
  title: string;
  subtitle: string;
  consumable: boolean;
  sparksAmount?: number;
  badge?: string;
}

export const ADDON_BUNDLE_ID = 'electrolab_addon_bundle';
export const LOGIC_PACK_ID = 'electrolab_pack_logic';
export const LOGIC_COMPONENT_TYPES: ReadonlySet<string> = new Set([
  'gate_and',
  'gate_or',
  'gate_not',
  'gate_xor',
  'timer_555',
]);
export const LOGIC_PRESET_CATEGORIES: ReadonlySet<string> = new Set([
  'Digital',
  'Oscillators',
]);

export const SENSORS_PACK_ID = 'electrolab_pack_sensors';
export const PDF_PACK_ID = 'electrolab_pack_pdf';
export const SENSORS_COMPONENT_TYPES: ReadonlySet<string> = new Set([
  'relay',
  'ldr',
  'transistor_npn',
]);
export const SENSORS_PRESET_CATEGORIES: ReadonlySet<string> = new Set([
  'Sensors',
]);

// Single all-in-one One-Time Add-On Pack (Separate from Monthly Pro & Pro Lifetime).
// NOTE: ID intentionally omits "pro", "sub", and "lifetime" so it never alters Pro status.
export const ADDON_PRODUCTS: AddonProduct[] = [
  {
    id: ADDON_BUNDLE_ID,
    category: 'pack',
    title: 'Complete Lab Add-On Pack',
    subtitle: '2,000 Bonus Sparks + Logic Gates & ICs + Power & Sensors + PDF Lab Report & BOM Export',
    consumable: false,
    sparksAmount: 2000,
    badge: 'ALL 5 IN 1 • ONE-TIME',
  },
];

export interface ProductDetailsResult {
  success: boolean;
  productId?: string;
  title?: string;
  description?: string;
  formattedPrice?: string;
  priceCurrencyCode?: string;
  error?: string;
}

interface GoogleBillingPlugin {
  checkProStatus(): Promise<ProStatusResult>;
  purchasePro(options?: { productId?: string; productType?: 'subs' | 'inapp' }): Promise<PurchaseResult>;
  getProductDetails(options?: { productId?: string; productType?: 'subs' | 'inapp' }): Promise<ProductDetailsResult>;
  restorePurchases(): Promise<ProStatusResult>;
}

// Register Native Capacitor Plugin
const NativeGoogleBilling = registerPlugin<GoogleBillingPlugin>('GoogleBilling');

// Smart regional currency detection (India vs US / UK / Tier-1 Global)
export const isIndianRegion = (): boolean => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Calcutta') || tz.includes('Kolkata') || tz.includes('India')) return true;
    const lang = (typeof navigator !== 'undefined' && navigator.language) || '';
    if (lang.includes('hi') || lang.endsWith('-IN') || lang.includes('_IN')) return true;
  } catch {}
  return false; // Default to Tier-1 / Global pricing ($1.99/mo, $9.99 lifetime)
};

export const BILLING_CONFIG = {
  MONTHLY_SUB_ID: 'electrolab_sub_monthly',
  LIFETIME_ID: 'electrolab_pro_lifetime',
  // Tier-1 (US/UK) stays identical to original ($1.99/mo and $9.99 lifetime), India gets affordable pricing (₹49/mo and ₹99 lifetime)
  DEFAULT_SUB_PRICE: isIndianRegion() ? '₹49/month' : '$1.99/month',
  DEFAULT_LIFETIME_PRICE: isIndianRegion() ? '₹99' : '$9.99',
  ORIGINAL_LIFETIME_PRICE: isIndianRegion() ? '₹499' : '$19.99',
  CURRENCY_SYMBOL: isIndianRegion() ? '₹' : '$',
  DEFAULT_SUB_DESCRIPTION:
    'Remove all ads and unlock all advanced circuits, 3D puzzles, oscilloscope tools, and DIY experiments. Cancel anytime.',
  DEFAULT_LIFETIME_DESCRIPTION:
    'One-time payment to remove all ads and permanently unlock all advanced circuits, 3D puzzles, and DIY experiments.',
};

class BillingService {
  private isProCached: boolean = false;
  private isInitialized: boolean = false;
  private cachedPrice: string = BILLING_CONFIG.DEFAULT_SUB_PRICE;
  private cachedLifetimePrice: string = BILLING_CONFIG.DEFAULT_LIFETIME_PRICE;
  private cachedSubDescription: string = BILLING_CONFIG.DEFAULT_SUB_DESCRIPTION;
  private cachedLifetimeDescription: string = BILLING_CONFIG.DEFAULT_LIFETIME_DESCRIPTION;
  private ownedAddonsSet: Set<string> = new Set();
  private listeners: ((isPro: boolean) => void)[] = [];
  private addonListeners: (() => void)[] = [];

  public readonly PRODUCT_ID = BILLING_CONFIG.MONTHLY_SUB_ID;

  constructor() {
    this.restoreTempProState();
    this.loadOwnedAddons();
  }

  private loadOwnedAddons() {
    try {
      const raw = localStorage.getItem('electrolab_owned_addons');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.ownedAddonsSet = new Set(parsed.filter((v): v is string => typeof v === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveOwnedAddons() {
    try {
      localStorage.setItem('electrolab_owned_addons', JSON.stringify(Array.from(this.ownedAddonsSet)));
    } catch {
      // ignore storage errors
    }
  }

  public isAddonOwned(productId: string): boolean {
    return this.ownedAddonsSet.has(productId);
  }

  /**
   * True when the user owns the single Complete Lab Add-On Pack (one-time).
   * Separate from Monthly Pro and Pro Lifetime.
   */
  public hasAddonBundle(): boolean {
    return this.isAddonOwned(ADDON_BUNDLE_ID);
  }

  /**
   * True when the user owns the Complete Lab Add-On Pack OR a previously bought Logic Pack.
   * NOTE: Monthly Pro and Pro Lifetime do NOT include this pack.
   */
  public hasLogicPack(): boolean {
    return this.hasAddonBundle() || this.isAddonOwned(LOGIC_PACK_ID);
  }

  /**
   * True when the user owns the Complete Lab Add-On Pack OR a previously bought Sensors Pack.
   * NOTE: Monthly Pro and Pro Lifetime do NOT include this pack.
   */
  public hasSensorsPack(): boolean {
    return this.hasAddonBundle() || this.isAddonOwned(SENSORS_PACK_ID);
  }

  /**
   * True when the user owns the Complete Lab Add-On Pack OR a previously bought PDF Pack.
   * NOTE: Monthly Pro and Pro Lifetime do NOT include this pack.
   */
  public hasPdfPack(): boolean {
    return this.hasAddonBundle() || this.isAddonOwned(PDF_PACK_ID);
  }

  /**
   * Guard so the one-time 2,000 bonus Sparks inside the bundle is awarded only once per device.
   */
  public claimBundleBonusSparksOnce(): boolean {
    try {
      const key = 'electrolab_bundle_sparks_granted';
      if (localStorage.getItem(key) === 'true') return false;
      localStorage.setItem(key, 'true');
      return true;
    } catch {
      return true;
    }
  }

  public isLogicComponent(type: string): boolean {
    return LOGIC_COMPONENT_TYPES.has(type);
  }

  public isSensorsComponent(type: string): boolean {
    return SENSORS_COMPONENT_TYPES.has(type);
  }

  public isLogicPreset(preset: { category: string; packId?: string }): boolean {
    return preset.packId === LOGIC_PACK_ID || LOGIC_PRESET_CATEGORIES.has(preset.category);
  }

  public isSensorsPreset(preset: { category: string; packId?: string }): boolean {
    return preset.packId === SENSORS_PACK_ID || SENSORS_PRESET_CATEGORIES.has(preset.category);
  }

  public isSensorsExperiment(exp: { packId?: string }): boolean {
    return exp.packId === SENSORS_PACK_ID;
  }

  public canAccessComponent(type: string, isProRequired?: boolean): boolean {
    if (!isProRequired) return true;
    if (this.isLogicComponent(type)) return this.hasLogicPack();
    if (this.isSensorsComponent(type)) return this.hasSensorsPack();
    return this.isPro;
  }

  public canAccessPreset(preset: { category: string; packId?: string; isPro?: boolean }): boolean {
    if (!preset.isPro) return true;
    if (this.isLogicPreset(preset)) return this.hasLogicPack();
    if (this.isSensorsPreset(preset)) return this.hasSensorsPack();
    return this.isPro;
  }

  public canAccessExperiment(exp: { isPro?: boolean; packId?: string }): boolean {
    if (!exp.isPro) return true;
    if (exp.packId === SENSORS_PACK_ID) return this.hasSensorsPack();
    if (exp.packId === LOGIC_PACK_ID) return this.hasLogicPack();
    return this.isPro;
  }

  public get ownedAddons(): string[] {
    return Array.from(this.ownedAddonsSet);
  }

  private restoreTempProState() {
    try {
      // Clear legacy temporary pass to prevent ad-loop bypassing purchases
      localStorage.removeItem('electrolab_temp_pro_expiry');
    } catch {
      // ignore storage errors
    }
  }

  public get priceDisplay(): string {
    return this.cachedPrice;
  }

  public get lifetimePriceDisplay(): string {
    return this.cachedLifetimePrice;
  }

  public get subDescriptionDisplay(): string {
    const trimmed = this.cachedSubDescription?.trim();
    return trimmed ? trimmed : BILLING_CONFIG.DEFAULT_SUB_DESCRIPTION;
  }

  public get lifetimeDescriptionDisplay(): string {
    const trimmed = this.cachedLifetimeDescription?.trim();
    return trimmed ? trimmed : BILLING_CONFIG.DEFAULT_LIFETIME_DESCRIPTION;
  }

  public get originalPriceDisplay(): string {
    return BILLING_CONFIG.ORIGINAL_LIFETIME_PRICE;
  }

  public get isIndia(): boolean {
    return isIndianRegion();
  }

  /**
   * Initialize and perform real-time verification with Google Play.
   * Checks for both active subscriptions and lifetime purchases.
   */
  public async init(): Promise<boolean> {
    await this.checkProStatus();
    this.isInitialized = true;
    
    // Attempt to load localized price from Google Play in background
    this.refreshProductDetails().catch(() => {});
    
    return this.isPro;
  }

  /**
   * Pro is active strictly via verified Google Play subscription or lifetime purchase
   */
  public get isPro(): boolean {
    return this.isProCached;
  }

  /**
   * Whether Pro is active permanently/subscription via Google Play
   */
  public get isRealPro(): boolean {
    return this.isProCached;
  }

  /**
   * Temporary Pro is discontinued to prevent ad loop cannibalizing sales
   */
  public get isTemporaryPro(): boolean {
    return false;
  }

  /**
   * Remaining minutes on temporary Pro pass
   */
  public get tempProRemainingMinutes(): number {
    return 0;
  }

  /**
   * Legacy method kept for interface compatibility
   */
  public grantTemporaryPro(_durationMinutes: number = 10): void {
    // Deprecated to prevent bypassing sales
  }

  /**
   * Check real-time Pro status with Google Play Billing
   */
  public async checkProStatus(): Promise<ProStatusResult> {
    if (Capacitor.isNativePlatform()) {
      try {
        const result = await NativeGoogleBilling.checkProStatus();
        this.updateProState(Boolean(result.isPro));
        if (Array.isArray(result.ownedAddons)) {
          let changed = false;
          result.ownedAddons.forEach((id) => {
            if (!this.ownedAddonsSet.has(id)) {
              this.ownedAddonsSet.add(id);
              changed = true;
            }
          });
          if (changed) {
            this.saveOwnedAddons();
            this.notifyAddonListeners();
          }
        }
        return result;
      } catch (err: any) {
        console.warn('[BillingService] Native checkProStatus error:', err);
        this.updateProState(false);
        return { isPro: false, error: err?.message || 'Failed to contact Google Play' };
      }
    } else {
      // Browser / Web fallback for local testing & development
      this.loadOwnedAddons();
      const stored = localStorage.getItem('electrolab_pro_dev') === 'true';
      this.updateProState(stored);
      this.notifyAddonListeners();
      return { isPro: stored, ownedAddons: this.ownedAddons, isMock: true };
    }
  }

  /**
   * Launch official Google Play Subscription flow (Monthly)
   */
  public async subscribeMonthly(): Promise<PurchaseResult> {
    return this.purchase(BILLING_CONFIG.MONTHLY_SUB_ID, 'subs');
  }

  /**
   * Launch official Google Play Lifetime Pass flow (Optional One-Time)
   */
  public async purchaseLifetime(): Promise<PurchaseResult> {
    return this.purchase(BILLING_CONFIG.LIFETIME_ID, 'inapp');
  }

  /**
   * Purchase a one-time Add-on (Sparks Pack, Topic Pack, or PDF Lab Report Pack).
   * Does not alter Pro status; consumable Sparks packs can be bought repeatedly.
   */
  public async purchaseAddon(product: AddonProduct): Promise<PurchaseResult> {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeGoogleBilling.purchasePro({
          productId: product.id,
          productType: 'inapp',
        });
        if (res.success && !product.consumable) {
          this.ownedAddonsSet.add(product.id);
          this.saveOwnedAddons();
          this.notifyAddonListeners();
        }
        return res;
      } catch (err: any) {
        console.error('[BillingService] Add-on purchase error:', err);
        return {
          success: false,
          isPro: this.isProCached,
          productId: product.id,
          message: err?.message || 'Google Play purchase could not be completed',
        };
      }
    } else {
      // Dev mode simulated add-on purchase for browser preview
      if (!product.consumable) {
        this.ownedAddonsSet.add(product.id);
        this.saveOwnedAddons();
        this.notifyAddonListeners();
      }
      return {
        success: true,
        isPro: this.isProCached,
        productId: product.id,
        message: `Dev Mode: Simulated purchase for ${product.title}`,
      };
    }
  }

  /**
   * Backward-compatible default purchase call
   */
  public async purchasePro(): Promise<PurchaseResult> {
    return this.subscribeMonthly();
  }

  private async purchase(productId: string, productType: 'subs' | 'inapp'): Promise<PurchaseResult> {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeGoogleBilling.purchasePro({ productId, productType });
        if (res.success && res.isPro) {
          this.updateProState(true);
        }
        return res;
      } catch (err: any) {
        console.error('[BillingService] Native purchase error:', err);
        return {
          success: false,
          isPro: this.isProCached,
          message: err?.message || 'Google Play purchase could not be completed',
        };
      }
    } else {
      // Dev mode simulated purchase for browser preview
      this.updateProState(true);
      localStorage.setItem('electrolab_pro_dev', 'true');
      return {
        success: true,
        isPro: true,
        message: 'Dev Mode: Simulated Google Play Purchase Activated',
      };
    }
  }

  /**
   * Fetch localized price from Google Play
   */
  public async refreshProductDetails(): Promise<string> {
    if (Capacitor.isNativePlatform()) {
      try {
        const details = await NativeGoogleBilling.getProductDetails({
          productId: BILLING_CONFIG.MONTHLY_SUB_ID,
          productType: 'subs',
        });
        if (details.success && details.formattedPrice) {
          this.cachedPrice = `${details.formattedPrice}/month`;
        }
        if (details.success && typeof details.description === 'string' && details.description.trim().length > 0) {
          this.cachedSubDescription = details.description.trim();
        } else {
          this.cachedSubDescription = BILLING_CONFIG.DEFAULT_SUB_DESCRIPTION;
        }

        const lifetimeDetails = await NativeGoogleBilling.getProductDetails({
          productId: BILLING_CONFIG.LIFETIME_ID,
          productType: 'inapp',
        });
        if (lifetimeDetails.success && lifetimeDetails.formattedPrice) {
          this.cachedLifetimePrice = lifetimeDetails.formattedPrice;
        }
        if (
          lifetimeDetails.success &&
          typeof lifetimeDetails.description === 'string' &&
          lifetimeDetails.description.trim().length > 0
        ) {
          this.cachedLifetimeDescription = lifetimeDetails.description.trim();
        } else {
          this.cachedLifetimeDescription = BILLING_CONFIG.DEFAULT_LIFETIME_DESCRIPTION;
        }

        return this.cachedPrice;
      } catch (e) {
        console.warn('[BillingService] Could not fetch live price:', e);
      }
    }
    return this.cachedPrice;
  }

  /**
   * Restore Purchases from Google Play
   */
  public async restorePurchases(): Promise<ProStatusResult> {
    return this.checkProStatus();
  }

  /**
   * Helper to toggle Pro in dev mode / testing
   */
  public devTogglePro(enabled?: boolean): boolean {
    const next = enabled !== undefined ? enabled : !this.isProCached;
    this.updateProState(next);
    localStorage.setItem('electrolab_pro_dev', next ? 'true' : 'false');
    return next;
  }

  /**
   * Helper to toggle an owned add-on in dev mode / testing
   */
  public devToggleAddon(productId: string, enabled?: boolean): boolean {
    const next = enabled !== undefined ? enabled : !this.ownedAddonsSet.has(productId);
    if (next) {
      this.ownedAddonsSet.add(productId);
    } else {
      this.ownedAddonsSet.delete(productId);
    }
    this.saveOwnedAddons();
    this.notifyAddonListeners();
    return next;
  }

  private notifyAddonListeners() {
    this.addonListeners.forEach((listener) => {
      try {
        listener();
      } catch (e) {
        console.error('[BillingService] Addon listener error:', e);
      }
    });
  }

  private updateProState(newVal: boolean) {
    this.isProCached = newVal;
    const effectivePro = this.isPro;
    this.listeners.forEach((listener) => {
      try {
        listener(effectivePro);
      } catch (e) {
        console.error('[BillingService] Listener error:', e);
      }
    });
    this.notifyAddonListeners();
  }

  /**
   * Subscribe to Pro status changes (e.g. upon refund, cancel, or purchase).
   * Fires strictly with `isPro` (never triggered as true by add-on packs).
   */
  public onProStatusChange(callback: (isPro: boolean) => void): () => void {
    this.listeners.push(callback);
    callback(this.isPro);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  /**
   * Subscribe to any entitlement change (Pro OR owned add-on packs).
   */
  public onEntitlementChange(callback: () => void): () => void {
    this.addonListeners.push(callback);
    callback();
    return () => {
      this.addonListeners = this.addonListeners.filter((l) => l !== callback);
    };
  }
}

export const billingService = new BillingService();
