/* ═══════════════════════════════════════════════════════════════════════════
   Portfolio — Prismal Liquid Glass Interaction Engine
   Optical meniscus & spring physics adapted from https://github.com/styropyr0/Prismal
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Damped harmonic oscillator spring (mirrors Prismal's SpringAnimator).
 */
class PrismalSpring {
    constructor(initial = 0, { stiffness = 320, damping = 26, mass = 1 } = {}) {
        this.value = initial;
        this.target = initial;
        this.velocity = 0;
        this.stiffness = stiffness;
        this.damping = damping;
        this.mass = mass;
    }

    step(dt) {
        const clampedDt = Math.min(dt, 0.032);
        const displacement = this.value - this.target;
        const springForce = -this.stiffness * displacement;
        const dampingForce = -this.damping * this.velocity;
        const acceleration = (springForce + dampingForce) / this.mass;
        this.velocity += acceleration * clampedDt;
        this.value += this.velocity * clampedDt;
        if (Math.abs(this.velocity) < 0.002 && Math.abs(displacement) < 0.002) {
            this.value = this.target;
            this.velocity = 0;
            return false;
        }
        return true;
    }
}

/**
 * Generates an SDF circular-arc meniscus displacement map (from Prismal's
 * sdRoundedRectRealistic + circleMapRealistic + getHeightFromDist) and binds it
 * to the inline SVG #prismal-lens-filter for real-time edge refraction in Chromium.
 */
function initPrismalLensRefraction() {
    const isChromium = /Chrome|Edg|Chromium/.test(navigator.userAgent) && !/Firefox/.test(navigator.userAgent);
    const svgSupported = CSS && CSS.supports && CSS.supports('backdrop-filter', 'url(#prismal-lens-filter)');
    if (!isChromium || !svgSupported) return;

    const feImage = document.getElementById('prismal-displacement-map');
    const feDisp = document.getElementById('prismal-displacement-node');
    const headerPill = document.querySelector('.header-pill');
    if (!feImage || !feDisp || !headerPill) return;

    const buildMap = () => {
        const rect = headerPill.getBoundingClientRect();
        const w = Math.max(120, Math.round(rect.width));
        const h = Math.max(44, Math.round(rect.height));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(w, h);
        const data = img.data;

        const halfW = w * 0.5;
        const halfH = h * 0.5;
        const radius = Math.min(halfH, 999);
        const bezel = Math.min(halfH * 0.62, 22);

        for (let y = 0; y < h; y++) {
            const py = y - halfH + 0.5;
            for (let x = 0; x < w; x++) {
                const px = x - halfW + 0.5;
                // sdRoundedRectRealistic
                const cx = Math.abs(px) - (halfW - radius);
                const cy = Math.abs(py) - (halfH - radius);
                const mx = Math.max(cx, 0);
                const my = Math.max(cy, 0);
                const outside = Math.hypot(mx, my) - radius;
                const inside = Math.min(Math.max(cx, cy), 0);
                const sd = outside + inside;

                let dx = 0;
                let dy = 0;
                if (sd <= 0 && -sd < bezel) {
                    // Analytic outward SDF gradient
                    let gx = 0;
                    let gy = 0;
                    if (cx >= 0 || cy >= 0) {
                        const len = Math.hypot(mx, my) || 1;
                        gx = Math.sign(px) * (mx / len);
                        gy = Math.sign(py) * (my / len);
                    } else {
                        const gradX = cx >= cy ? 1 : 0;
                        gx = Math.sign(px) * gradX;
                        gy = Math.sign(py) * (1 - gradX);
                    }
                    // Circular-arc meniscus profile: 1 - sqrt(1 - u^2)
                    const u = Math.max(0, Math.min(1, 1 - (-sd / bezel)));
                    const bend = 1 - Math.sqrt(Math.max(0, 1 - u * u));
                    dx = -gx * bend;
                    dy = -gy * bend;
                }

                const idx = (y * w + x) * 4;
                data[idx] = Math.round(128 + dx * 127);
                data[idx + 1] = Math.round(128 + dy * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        feImage.setAttribute('href', canvas.toDataURL('image/png'));
        feDisp.setAttribute('scale', '9');
        document.documentElement.classList.add('prismal-refract-enabled');
    };

    buildMap();
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(buildMap, 180);
    }, { passive: true });
}

document.addEventListener('DOMContentLoaded', () => {
    const htmlElement = document.documentElement;
    const themeToggle = document.getElementById('theme-toggle');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');

    // --- Theme Toggle (Neutral Obsidian Dark / Alabaster Pearl Light) ---
    const applyTheme = (theme) => {
        htmlElement.setAttribute('data-theme', theme);
        if (themeColorMeta) {
            themeColorMeta.setAttribute('content', theme === 'light' ? '#f2ede4' : '#0a0a09');
        }
    };

    const savedTheme = localStorage.getItem('theme') || 'dark';
    applyTheme(savedTheme);

    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            const currentTheme = htmlElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            applyTheme(newTheme);
            localStorage.setItem('theme', newTheme);
        });
    }

    // --- Mobile Navigation ---
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    const navItems = Array.from(document.querySelectorAll('.nav-link'));
    const header = document.querySelector('.header');

    if (hamburger && navLinks) {
        hamburger.addEventListener('click', () => {
            const isOpen = hamburger.classList.toggle('active');
            navLinks.classList.toggle('active', isOpen);
            hamburger.setAttribute('aria-expanded', String(isOpen));
        });

        navItems.forEach((item) => {
            item.addEventListener('click', () => {
                hamburger.classList.remove('active');
                navLinks.classList.remove('active');
                hamburger.setAttribute('aria-expanded', 'false');
            });
        });

        document.addEventListener('click', (e) => {
            if (navLinks.classList.contains('active') && !navLinks.contains(e.target) && !hamburger.contains(e.target)) {
                hamburger.classList.remove('active');
                navLinks.classList.remove('active');
                hamburger.setAttribute('aria-expanded', 'false');
            }
        });
    }

    // --- Sliding Liquid Glass Lens inside Floating Nav (PrismalTabBar-inspired) ---
    const navLens = document.querySelector('.nav-lens');
    const lensX = new PrismalSpring(0, { stiffness: 360, damping: 28 });
    const lensW = new PrismalSpring(0, { stiffness: 360, damping: 30 });
    let lensVisible = false;
    let lensRaf = null;
    let lastLensTime = 0;

    const animateLens = (now) => {
        const dt = lastLensTime ? (now - lastLensTime) / 1000 : 0.016;
        lastLensTime = now;
        const movingX = lensX.step(dt);
        const movingW = lensW.step(dt);
        if (navLens) {
            navLens.style.transform = `translate3d(${lensX.value}px, 0, 0)`;
            navLens.style.width = `${Math.max(0, lensW.value)}px`;
        }
        if (movingX || movingW) {
            lensRaf = requestAnimationFrame(animateLens);
        } else {
            lensRaf = null;
            lastLensTime = 0;
        }
    };

    const moveLensTo = (el, instant = false) => {
        if (!navLens || !navLinks || !el || window.innerWidth <= 960) {
            if (navLens) navLens.style.opacity = '0';
            return;
        }
        const parentRect = navLinks.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const targetX = elRect.left - parentRect.left;
        const targetW = elRect.width;

        if (!lensVisible || instant) {
            lensX.value = lensX.target = targetX;
            lensW.value = lensW.target = targetW;
            navLens.style.transform = `translate3d(${targetX}px, 0, 0)`;
            navLens.style.width = `${targetW}px`;
            navLens.style.opacity = '1';
            lensVisible = true;
            return;
        }

        lensX.target = targetX;
        lensW.target = targetW;
        navLens.style.opacity = '1';
        if (!lensRaf) {
            lastLensTime = 0;
            lensRaf = requestAnimationFrame(animateLens);
        }
    };

    navItems.forEach((item) => {
        item.addEventListener('mouseenter', () => moveLensTo(item));
    });

    if (navLinks) {
        navLinks.addEventListener('mouseleave', () => {
            const activeItem = navLinks.querySelector('.nav-link.active');
            if (activeItem) {
                moveLensTo(activeItem);
            } else if (navLens) {
                navLens.style.opacity = '0';
                lensVisible = false;
            }
        });
    }

    // --- Scroll Animations (Intersection Observer) ---
    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        },
        { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    document.querySelectorAll('.fade-in').forEach((el) => observer.observe(el));

    // --- Footer Current Year ---
    const yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // --- Active Nav Link Scrollspy + Scrolled Header Depth ---
    const sections = Array.from(document.querySelectorAll('.section'));
    const updateActiveNav = () => {
        const scrollY = window.pageYOffset;
        if (header) header.classList.toggle('scrolled', scrollY > 24);

        let current = '';
        sections.forEach((section) => {
            const sectionTop = section.offsetTop - 160;
            const sectionHeight = section.offsetHeight;
            if (scrollY >= sectionTop && scrollY < sectionTop + sectionHeight) {
                current = section.getAttribute('id');
            }
        });

        let activeEl = null;
        navItems.forEach((item) => {
            const isMatch = item.getAttribute('href') === `#${current}`;
            item.classList.toggle('active', isMatch);
            if (isMatch) activeEl = item;
        });

        if (activeEl) {
            moveLensTo(activeEl);
        } else if (scrollY < 240 && navLens && !navLinks.matches(':hover')) {
            navLens.style.opacity = '0';
            lensVisible = false;
        }
    };

    window.addEventListener('scroll', updateActiveNav, { passive: true });
    window.addEventListener('resize', () => {
        const activeEl = navLinks && navLinks.querySelector('.nav-link.active');
        if (activeEl) moveLensTo(activeEl, true);
    }, { passive: true });
    updateActiveNav();

    // --- Interactive Cursor-Tracked Specular Glow + Spring Press Feedback ---
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
        const glassCards = document.querySelectorAll('.glass-card');
        glassCards.forEach((card) => {
            card.addEventListener('pointermove', (e) => {
                const rect = card.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                card.style.setProperty('--gx', `${x.toFixed(1)}%`);
                card.style.setProperty('--gy', `${y.toFixed(1)}%`);
                card.style.setProperty('--glow', '1');
            }, { passive: true });

            card.addEventListener('pointerleave', () => {
                card.style.setProperty('--glow', '0');
            }, { passive: true });
        });

        // Subtle spring press feedback on interactive glass buttons
        const pressTargets = document.querySelectorAll('.btn, .social-icon');
        pressTargets.forEach((el) => {
            el.addEventListener('pointerdown', () => {
                el.style.setProperty('--press-scale', '0.95');
            });
            const release = () => el.style.setProperty('--press-scale', '1');
            el.addEventListener('pointerup', release);
            el.addEventListener('pointerleave', release);
            el.addEventListener('pointercancel', release);
        });

        // Subtle 3D tilt on Hero Liquid Glass Portrait Slab
        const heroFrame = document.querySelector('.image-wrapper');
        if (heroFrame) {
            heroFrame.addEventListener('pointermove', (e) => {
                const rect = heroFrame.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width - 0.5;
                const ny = (e.clientY - rect.top) / rect.height - 0.5;
                heroFrame.style.setProperty('--tilt-y', `${(nx * 14).toFixed(2)}deg`);
                heroFrame.style.setProperty('--tilt-x', `${(-ny * 12).toFixed(2)}deg`);
            }, { passive: true });
            heroFrame.addEventListener('pointerleave', () => {
                heroFrame.style.setProperty('--tilt-y', '-6deg');
                heroFrame.style.setProperty('--tilt-x', '4deg');
            }, { passive: true });
        }
    }

    // --- Initialize Prismal SVG Edge Refraction ---
    if (!reducedMotion) {
        initPrismalLensRefraction();
    }

    // --- Lightbox Modal ---
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxClose = document.querySelector('.lightbox-close');
    const expandableImages = document.querySelectorAll('.feature-img, .feature-img-small, .timeline-img, .gallery-item img');

    const closeLightbox = () => {
        if (lightbox) lightbox.classList.remove('show');
    };

    expandableImages.forEach((img) => {
        img.addEventListener('click', () => {
            if (lightbox && lightboxImg) {
                lightboxImg.src = img.src;
                lightboxImg.alt = img.alt || '';
                lightbox.classList.add('show');
            }
        });
    });

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target !== lightboxImg) closeLightbox();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeLightbox();
    });

    // --- Download Button Animation ---
    const downloadBtns = document.querySelectorAll('.btn-download-source, .btn-download-nosource');
    downloadBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const downloadUrl = btn.getAttribute('href');
            // Let external release page links open directly in a new tab
            if (btn.getAttribute('target') === '_blank') return;

            e.preventDefault();
            if (btn.classList.contains('downloading')) return;

            const originalHtml = btn.innerHTML;
            btn.classList.add('downloading');
            btn.style.pointerEvents = 'none';

            let progress = 0;
            const interval = setInterval(() => {
                progress += 5;
                if (progress <= 100) {
                    btn.innerHTML = `
                        <div class="download-progress-bar" style="width: ${progress}%"></div>
                        <span class="download-text">Downloading... ${progress}%</span>
                    `;
                } else {
                    clearInterval(interval);
                    btn.innerHTML = `
                        <svg class="btn-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                        <span>Completed!</span>
                    `;

                    const tempLink = document.createElement('a');
                    tempLink.href = downloadUrl;
                    tempLink.setAttribute('download', '');
                    document.body.appendChild(tempLink);
                    tempLink.click();
                    document.body.removeChild(tempLink);

                    setTimeout(() => {
                        btn.innerHTML = originalHtml;
                        btn.classList.remove('downloading');
                        btn.style.pointerEvents = 'auto';
                    }, 3000);
                }
            }, 90);
        });
    });
});
