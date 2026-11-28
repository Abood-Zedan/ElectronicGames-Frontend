import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, ArrowUpRight, Gamepad2, Mail, MapPin } from "lucide-react";
import { Logo } from "./Header";
export default function Footer({ openPanel, onInfo }) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  return (
    <>
      <section
        className="newsletter container"
        aria-labelledby="newsletter-heading"
      >
        <div className="newsletter-symbol">
          <Mail size={29} />
        </div>
        <div className="newsletter-copy">
          <span className="eyebrow">GOOD THINGS. STRAIGHT TO YOUR INBOX.</span>
          <h2 id="newsletter-heading">Stay in the game.</h2>
          <p>New releases, fresh gear, and offers worth opening.</p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(true);
          }}
        >
          <label className="sr-only" htmlFor="newsletter-email">
            Your email address
          </label>
          <div className="newsletter-input">
            <input
              id="newsletter-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setSubmitted(false);
              }}
              placeholder="Your email address"
            />
            <button aria-label="Subscribe to newsletter" type="submit">
              <ArrowRight size={20} />
            </button>
          </div>
          <p className="newsletter-status" role="status">
            {submitted ? (
              "Thanks! This preview does not send or store subscriptions."
            ) : (
              <>
                A little gaming inspiration. No spam.{" "}
                <button type="button" onClick={() => onInfo("Privacy")}>
                  Privacy details
                </button>
              </>
            )}
          </p>
        </form>
      </section>
      <footer className="site-footer">
        <div className="container footer-center-logo">
          <img
            src="/images/footer-center-logo.png"
            alt=""
            width="55"
            height="55"
          />
        </div>
        <div className="container footer-grid">
          <div className="footer-about">
            <Logo />
            <p>
              For the love of the game.
              <br />
              Your destination for consoles, games, and the gear that makes
              every session better.
            </p>
            <div className="footer-location">
              <MapPin size={14} />
              Nablus, Palestine
            </div>
          </div>
          <div className="footer-column">
            <h3>Explore</h3>
            <Link to="/">Home</Link>
            <Link to="/about-us">About Us</Link>
            <Link to="/shop">All products</Link>
            <Link to="/bundles">Gaming bundles</Link>
            <Link to="/brands">Our brands</Link>
            <Link to="/shop?offers=true">Latest offers</Link>
          </div>
          <div className="footer-column">
            <h3>Here to help</h3>
            <Link to="/warranty-maintenance">Warranty &amp; Maintenance</Link>
            <Link to="/cancellation-policy">Cancellation Policy</Link>
            {[
              "Contact us",
              "Shipping & delivery",
              "Returns & refunds",
              "Frequently asked questions",
            ].map((label) => (
              <button key={label} onClick={() => onInfo(label)}>
                {label}
              </button>
            ))}
          </div>
          <div className="footer-column">
            <h3>Your space</h3>
            <button onClick={() => openPanel("account")}>My account</button>
            <button onClick={() => openPanel("account")}>My orders</button>
            <button onClick={() => openPanel("wishlist")}>My wishlist</button>
            <button onClick={() => openPanel("cart")}>Shopping cart</button>
          </div>
          <div className="footer-message">
            <Gamepad2 size={30} />
            <h3>
              Made for
              <br />
              every player.
            </h3>
            <Link to="/shop">
              Find your next level
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()} ElectronicGames. All rights reserved.
          </span>
          <span>Demo storefront · Sample prices & availability</span>
          <div>
            <button onClick={() => onInfo("Privacy")}>Privacy</button>
            <button onClick={() => onInfo("Terms")}>Terms</button>
          </div>
        </div>
      </footer>
    </>
  );
}
