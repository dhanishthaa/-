// Quiet Atelier style reminder: the storefront is an asymmetric editorial sequence, not a generic product grid.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Menu, MessageCircle, MoveUpRight, X } from "lucide-react";
import { Link } from "wouter";
import Reveal from "@/components/Reveal";
import ProductBottle from "@/components/ProductBottle";
import ProductGallery from "@/components/ProductGallery";
import Atelier from "@/components/Atelier";
import InstagramFollowPopup from "@/components/InstagramFollowPopup";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { defaultProducts, type Product } from "@/data/products";
import { DEFAULT_HERO_CAROUSEL, fetchRemoteProducts, fetchWebsiteContent, sanitizeRichText, type HeroCarouselSettings, type WebsiteContentItem } from "@/lib/supabase";
import { DEFAULT_WHATSAPP_NUMBER, DEFAULT_WHATSAPP_TEXT, INSTAGRAM_URL, readLogoUrl } from "@/data/brand";
import { useAutoHideNavbar } from "@/hooks/useAutoHideNavbar";
import { useShopify } from "@/contexts/ShopifyContext";
import CartDrawer from "@/components/CartDrawer";

const whatsappNumber = DEFAULT_WHATSAPP_NUMBER;
const whatsappText = DEFAULT_WHATSAPP_TEXT;

gsap.registerPlugin(ScrollTrigger);

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { scrolled, navFolded } = useAutoHideNavbar(menuOpen, 20);
  const [navLight, setNavLight] = useState(true);
  const [products, setProducts] = useState<Product[]>(defaultProducts);
  const [heroCarousel, setHeroCarousel] = useState<HeroCarouselSettings>(DEFAULT_HERO_CAROUSEL);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPreviousIndex, setHeroPreviousIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [websiteContent, setWebsiteContent] = useState<WebsiteContentItem[]>([]);
  const heroTouchStart = useRef<number | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const editorialRootRef = useRef<HTMLDivElement | null>(null);
  const { commerceProducts, enrichProducts, error } = useShopify();

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    fetchRemoteProducts().then((remote) => { if (remote?.length) setProducts(enrichProducts(remote)); });
    fetchWebsiteContent().then((remote) => { if (remote) setWebsiteContent(remote); });
  }, [enrichProducts]);

  useEffect(() => {
    if (commerceProducts) setProducts((current) => enrichProducts(current));
  }, [commerceProducts, enrichProducts]);

  useEffect(() => {
    let frame = 0;
    const updateNavbarTone = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const nav = document.querySelector<HTMLElement>(".site-nav");
        const navHeight = nav?.getBoundingClientRect().height ?? 64;
        const probeY = Math.min(window.innerHeight - 1, navHeight + 8);
        const currentSection = Array.from(document.querySelectorAll<HTMLElement>("main > section, .site-footer")).find((section) => {
          const rect = section.getBoundingClientRect();
          return rect.top <= probeY && rect.bottom > probeY;
        });
        setNavLight(Boolean(currentSection?.classList.contains("home-hero") || currentSection?.classList.contains("site-footer")));
      });
    };
    updateNavbarTone();
    window.addEventListener("scroll", updateNavbarTone, { passive: true });
    window.addEventListener("resize", updateNavbarTone);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateNavbarTone);
      window.removeEventListener("resize", updateNavbarTone);
    };
  }, []);

  const advanceHero = (direction: 1 | -1) => {
    const slideCount = Math.max(heroCarousel.desktop.length, heroCarousel.mobile.length, 1);
    if (slideCount < 2) return;
    setHeroPreviousIndex(heroIndex);
    setHeroIndex((current) => (current + direction + slideCount) % slideCount);
  };

  useEffect(() => {
    if (heroPaused || Math.max(heroCarousel.desktop.length, heroCarousel.mobile.length) < 2) return;
    const timer = window.setInterval(() => advanceHero(1), heroCarousel.interval);
    return () => window.clearInterval(timer);
  }, [heroCarousel.desktop.length, heroCarousel.mobile.length, heroCarousel.interval, heroPaused, heroIndex]);

  const desktopHeroSlides = heroCarousel.desktop.length ? heroCarousel.desktop : DEFAULT_HERO_CAROUSEL.desktop;
  const mobileHeroSlides = heroCarousel.mobile.length ? heroCarousel.mobile : desktopHeroSlides;
  const currentDesktopHero = desktopHeroSlides[heroIndex % desktopHeroSlides.length] ?? desktopHeroSlides[0];
  const previousDesktopHero = desktopHeroSlides[heroPreviousIndex % desktopHeroSlides.length] ?? currentDesktopHero;
  const currentMobileHero = mobileHeroSlides[heroIndex % mobileHeroSlides.length] ?? mobileHeroSlides[0];
  const previousMobileHero = mobileHeroSlides[heroPreviousIndex % mobileHeroSlides.length] ?? currentMobileHero;
  const pauseHeroForPointer = () => { if (window.matchMedia("(pointer:fine)").matches) setHeroPaused(true); };
  const resumeHeroForPointer = () => { if (window.matchMedia("(pointer:fine)").matches) setHeroPaused(false); };
  const content = (id: string, fallback: string) => id === "home-hero-tagline" ? "Become<br>isth." : sanitizeRichText(websiteContent.find((item) => item.id === id)?.html || fallback);

  useLayoutEffect(() => {
    const root = editorialRootRef.current;
    if (!root) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
    if (reduceMotion || coarsePointer) return;

    const context = gsap.context(() => {
      const heroTargets = [
        root.querySelector<HTMLElement>(".home-hero h1"),
        root.querySelector<HTMLElement>(".home-hero .hero-description"),
        root.querySelector<HTMLElement>(".home-hero .hero-cta-row"),
        root.querySelector<HTMLElement>(".home-hero .hero-reference-queries"),
      ].filter((element): element is HTMLElement => Boolean(element));
      if (heroTargets.length) {
        gsap.from(heroTargets, {
          autoAlpha: 0,
          y: 14,
          duration: 0.64,
          ease: "power2.out",
          stagger: 0.1,
        });
      }

      const heroImage = root.querySelector(".home-hero-image");
      if (heroImage) {
        gsap.to(heroImage, {
          yPercent: 5,
          ease: "none",
          scrollTrigger: { trigger: ".home-hero", start: "top top", end: "bottom top", scrub: 0.65 },
        });
      }


      gsap.utils.toArray<HTMLElement>(".editorial-motion-panel").forEach((panel) => {
        gsap.from(panel, {
          y: 34,
          duration: 0.9,
          ease: "power2.out",
          scrollTrigger: { trigger: panel, start: "top 82%", once: true },
        });
      });
    }, root);

    return () => context.revert();
  }, []);

  const visibleProducts = products;
  const featured = useMemo(() => visibleProducts.filter((product) => product.featured).slice(0, 2), [visibleProducts]);
  const more = useMemo(() => visibleProducts.filter((product) => !product.featured), [visibleProducts]);

  const openProduct = (product: Product) => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    setSelectedProduct(product);
    setProductDialogOpen(true);
  };

  const closeProduct = () => {
    setProductDialogOpen(false);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    const closingId = selectedProduct?.id;
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedProduct((current) => current?.id === closingId ? null : current);
      closeTimerRef.current = null;
    }, 260);
  };

  return <div ref={editorialRootRef} className="site-shell editorial-home">
    <header className={`site-nav ${scrolled ? "is-scrolled" : ""} ${navLight ? "is-light-nav" : "is-dark-nav"} ${navFolded ? "is-folded" : ""}`}>
      <Link href="/home" className="site-brand"><img className="brand-logo brand-logo-dark" src={readLogoUrl()} alt="isth" /></Link>
      <nav className="desktop-nav" aria-label="Main navigation"><Link href="/about">Our Story</Link><a href="#collection">Fragrances</a><a href="#atelier">Atelier</a><a href="#contact">Contact</a></nav>
      <div className="site-actions"><CartDrawer /><button className="menu-toggle" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation">{menuOpen ? <X size={19} /> : <Menu size={19} />}</button></div>
    </header>
    <div id="mobile-navigation" className={`mobile-drawer ${menuOpen ? "is-open" : ""}`} aria-hidden={!menuOpen} inert={!menuOpen}><nav aria-label="Mobile navigation"><Link href="/about" onClick={() => setMenuOpen(false)}>Our Story</Link><a href="#collection" onClick={() => setMenuOpen(false)}>Fragrances</a><a href="#atelier" onClick={() => setMenuOpen(false)}>Atelier</a><a href="#contact" onClick={() => setMenuOpen(false)}>Contact</a></nav></div>
    <InstagramFollowPopup />

    <main>
      <section className="home-hero" onMouseEnter={pauseHeroForPointer} onMouseLeave={resumeHeroForPointer} onTouchStart={(event) => { heroTouchStart.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const start = heroTouchStart.current; heroTouchStart.current = null; const end = event.changedTouches[0]?.clientX ?? start; if (start !== null && end !== null && Math.abs(end - start) > 42) advanceHero(end < start ? 1 : -1); }}>
        <div className="home-hero-image-stack" aria-hidden="true"><picture key={`previous-${previousDesktopHero.id}-${heroPreviousIndex}`} className="home-hero-image-layer home-hero-image-layer--previous"><source media="(max-width: 900px)" srcSet={previousMobileHero.url} /><img src={previousDesktopHero.url} alt="" loading="lazy" style={{ objectPosition: `${previousDesktopHero.focalX}% ${previousDesktopHero.focalY}%` }} /></picture><picture key={`current-${currentDesktopHero.id}-${heroIndex}`} className="home-hero-image-layer home-hero-image-layer--current"><source media="(max-width: 900px)" srcSet={currentMobileHero.url} /><img src={currentDesktopHero.url} alt="" fetchPriority="high" style={{ objectPosition: `${currentDesktopHero.focalX}% ${currentDesktopHero.focalY}%` }} /></picture></div><div className="home-hero-flower" aria-hidden="true" /><div className="home-hero-overlay" aria-hidden="true" />
        <div className="home-hero-reference-content"><h1 className="hero-tagline" aria-label={content("home-hero-tagline", "Become<br>isth.").replace(/<br\s*\/?/gi, " ")}><span className="hero-reference-word">Become</span><span className="hero-reference-word hero-reference-word--indent">isth.</span></h1></div><a className="cherry-button hero-reference-queries" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Queries</a>
        <div className="hero-reference-footer"><p>Fragrance is the quiet space between<br className="hero-reference-break" /> who you are and who you become.</p><a href="#collection">Discover the collection <ArrowRight size={18} /></a></div>
      </section>

      <section className="after-hero-reference" aria-labelledby="house-story-title">
        <div className="after-hero-story-copy">
          <h2 id="house-story-title">Made for<br />the<br />stories on skin.</h2>
          <p className="after-hero-story-description">We create expressive fragrances that move with you — intimate compositions of memory, instinct and unexpected notes. Each scent is less a finishing touch, and more a way of arriving.</p>
          <Link className="after-hero-story-link" href="/about" aria-label="Read our story">READ OUR STORY <ArrowRight size={18} strokeWidth={1.2} aria-hidden="true" /></Link>
        </div>
        <figure className="after-hero-story-figure after-hero-story-figure--left">
          <div className="after-hero-story-frame after-hero-story-frame--left"><img src="/assets/isth-after-hero-silk-study.jpg" alt="Amber perfume bottle resting on ivory silk beside a blush flower." loading="lazy" /></div>
        </figure>
        <figure className="after-hero-story-figure after-hero-story-figure--right">
          <div className="after-hero-story-frame after-hero-story-frame--right"><img src="/assets/isth-after-hero-botanical-study.jpg" alt="Blush flower and amber resin arranged on warm ivory linen." loading="lazy" /></div>
        </figure>
      </section>

      <section id="collection" className="collection-section"><div className="section-heading"><Reveal><h2 dangerouslySetInnerHTML={{ __html: content("home-collection-heading", "Find your<br><em>signature.</em>") }} /></Reveal><Reveal delay={80}><p dangerouslySetInnerHTML={{ __html: content("home-collection-copy", "Each isth composition is made to be worn close. Browse by feeling, not by family.") }} /></Reveal></div>
        <div className="collection-offer-banner" role="status"><strong>40% OFF across the fragrance collection</strong><span>MRP is shown with the current buying price beside it. Shopify applies the offer automatically at checkout with code <b>ISTH40</b>.</span></div>
        {error && <p className="cart-error" role="alert">Shopify purchasing is unavailable: {error}</p>}
        <Reveal className="collection-editorial-photo" delay={100}><div aria-hidden="true" /></Reveal>
        <div className="featured-grid">{featured.map((product, index) => <Reveal key={product.id} delay={index * 80}><ProductBottle product={product} onOpen={openProduct} /></Reveal>)}<Reveal delay={150} className="collection-note"><div className="note-card"><h3>Not a perfume<br /><em>for everyone.</em></h3><p>It is a signature for the person who found it.</p><a href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`} target="_blank">Ask the house <MoveUpRight size={14} /></a></div></Reveal></div>
        <div className="catalog-heading"><div><p className="eyebrow catalog-label">THE COLLECTION</p></div></div>
        <section className="alter-ego-strip" aria-label="Find your alter ego">
          <p><span>Find your</span> <em>alter ego.</em></p>
        </section>
        <div className="catalog-grid">{more.map((product, index) => <Reveal key={product.id} delay={(index % 3) * 60}><ProductBottle product={product} compact onOpen={openProduct} /></Reveal>)}</div>
      </section>

      <section className="imperial-editorial" aria-labelledby="imperial-editorial-title">
        <div className="imperial-editorial-media">
          <div className="imperial-editorial-photo imperial-editorial-photo--bottles"><img src="/assets/isth-imperial-bottles-editorial.jpg" alt="Amber Imperial perfume bottles among moss, botanicals and petals." loading="lazy" /></div>
          <div className="imperial-editorial-photo imperial-editorial-photo--portrait"><img src="/assets/isth-editorial-about.webp" alt="Warm editorial portrait for the Imperial fragrance story" loading="lazy" /></div>
          <div className="imperial-editorial-photo imperial-editorial-photo--linen"><img src="/assets/isth-ingredients-editorial_4fe9c8a1.png" alt="Perfume ingredients arranged on linen" loading="lazy" /></div>
        </div>
        <div className="imperial-editorial-copy">
          <h2 id="imperial-editorial-title">A scent should feel<br /><em>like déjà vu.</em></h2>
          <p>Apply where your pulse lives. Let the warmth of skin reveal the composition slowly, one memory at a time.</p>
          <a className="text-link" href="#contact">Meet Imperial <ArrowRight size={16} /></a>
        </div>
      </section>

      <section className="memory-editorial" aria-labelledby="memory-editorial-title">
        <div className="memory-editorial-heading">
          <p className="eyebrow">NOTES FROM THE HOUSE</p>
          <h2 id="memory-editorial-title">Scent, memory<br /><em>&amp; the in-between.</em></h2>
        </div>
        <p className="memory-editorial-note">Essays on the invisible,<br />written from the world of ISTH</p>
        <div className="memory-editorial-cards">
          <article className="memory-editorial-card">
            <div className="memory-editorial-frame memory-editorial-frame--square"><img src="/assets/isth-hero-golden-editorial.png" alt="Golden perfume bottle resting on soft fabric" loading="lazy" /></div>
            <p className="memory-editorial-kicker">FIELD NOTES • MEMORY</p>
            <h3>Why we remember in fragrance</h3>
          </article>
          <article className="memory-editorial-card">
            <div className="memory-editorial-frame memory-editorial-frame--portrait"><img src="/assets/isth-editorial-about.webp" alt="Portrait of a woman experiencing a signature scent" loading="lazy" /></div>
            <p className="memory-editorial-kicker">RITUALS • SIGNATURE</p>
            <h3>The intimacy of a signature scent</h3>
          </article>
        </div>
      </section>

      <section className="quote-video-section editorial-motion-panel"><div className="quote-video-backdrop" aria-hidden="true" /><div className="quote-video-copy"><h2 className="master-content-quote" dangerouslySetInnerHTML={{ __html: content("home-quote", "Life is not just about,<br>living &amp; surviving.<br>It's about feeling it,<br>enjoying it, &amp; making memories.") }} /><a className="cherry-button" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Queries</a></div></section>

      <Atelier />

      <section id="contact" className="contact-section editorial-motion-panel"><div className="contact-lockup" aria-label="isth Parfums"><img src={readLogoUrl()} alt="isth" /><span>Parfums</span></div><div className="contact-content"><div><h2>Come a little<br /><em>closer.</em></h2></div><div className="contact-details"><p>For product details, stockist enquiries, or simply to find the note that fits, speak with us directly.</p><a className="cherry-button" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Queries</a><a className="text-link support-email" href="mailto:isth.support@gmail.com">isth.support@gmail.com <MoveUpRight size={13} /></a></div></div><div className="contact-social-rows" aria-label="Follow isth online"><div className="contact-social-row"><span>Follow Our Journey</span><a className="contact-social-button" href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="Follow ISTH on Instagram"><img src="/assets/instagram-icon.png" alt="" aria-hidden="true" /> <span>Explore</span></a></div><div className="contact-social-row"><span>Join Our Circle</span><a className="contact-social-button" href="https://chat.whatsapp.com/GpVg3lY8eppEks5yo3C04e" target="_blank" rel="noreferrer" aria-label="Enter the isth WhatsApp community"><img src="/assets/whatsapp-icon.png" alt="" aria-hidden="true" /> <span>Enter</span></a></div></div></section>
    </main>
    <Dialog open={productDialogOpen} onOpenChange={(open) => { if (!open) closeProduct(); }}>
      {selectedProduct && <DialogContent forceMount className={`product-dialog product-dialog--${selectedProduct.id}`} overlayClassName={`product-dialog-overlay product-dialog-overlay--${selectedProduct.id}`} style={{ "--dialog-product-tone": selectedProduct.color } as CSSProperties} showCloseButton={false} aria-label={`${selectedProduct.name} details`}>
        <DialogClose className="dialog-close" aria-label="Close product details"><X size={19} strokeWidth={1.4} /><span className="sr-only">Close product details</span></DialogClose>
          <div className="product-dialog-layout">
          <div className="dialog-product-media">
            <ProductGallery product={selectedProduct} />
          </div>
          <div className="product-dialog-copy">
            <DialogTitle className="product-dialog-title">{selectedProduct.name}</DialogTitle>
            <div className="dialog-specs">
              <div><span>Notes</span><p className="dialog-notes">{selectedProduct.notes}</p></div>
              <div><span>Composition</span><p className="dialog-description">{selectedProduct.description}</p></div>
            </div>
            <a className="cherry-button" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello isth, I have a question about the ${selectedProduct.name} fragrance.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Ask about this scent</a>
          </div>
        </div>
      </DialogContent>}
    </Dialog>
    <footer className="site-footer"><div className="footer-top"><div><a href="/home" className="footer-brand"><img className="brand-logo brand-logo-dark" src={readLogoUrl()} alt="isth" /></a><p>estd. 2021</p></div><div className="footer-links"><div><span>Explore</span><Link href="/about">About</Link><a href="#collection">The Collection</a><Link href="/guides/choosing-a-fragrance/">Choosing a fragrance</Link><a href="#atelier">Atelier</a></div><div><span>Direct</span><a href="mailto:isth.support@gmail.com">Email</a><a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">WhatsApp</a><a className="footer-instagram" href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="Instagram"><img src="/assets/instagram-icon.png" alt="" aria-hidden="true" width={16} height={16} />Instagram</a></div></div></div><div className="footer-bottom"><span>© 2026 isth Fragrance House</span><span>Gujarat, India / Mon–Sat, 10am–7pm IST</span><span>Privacy · Terms</span></div></footer>
  </div>;
}
