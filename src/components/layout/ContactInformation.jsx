import { ArrowUpRight, MapPin } from "lucide-react";
import { contactInformation } from "../../content/contactInformation";
import "../../styles/contact-information.css";

export default function ContactInformation() {
  return (
    <div className="contact-information">
      <div className="contact-store">
        <strong>{contactInformation.storeName}</strong>
        <p>
          <MapPin size={18} aria-hidden="true" /> {contactInformation.location}
        </p>
      </div>
      <section aria-labelledby="contact-social-heading">
        <h3 id="contact-social-heading">Connect with us</h3>
        <p className="contact-social-intro">
          Find us on your favorite social platform.
        </p>
        <ul className="contact-social-links">
          {contactInformation.socialLinks.map(({ name, url, icon }) => (
            <li key={name}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`ElectronicGames on ${name} (opens in a new tab)`}
              >
                <img src={icon} width="24" height="24" alt="" />
                <span>
                  {name}
                  <small>Opens in a new tab</small>
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
