import {
  Eye,
  Target,
  ShieldCheck,
  Heart,
  RefreshCw,
  BadgeCheck,
  Handshake,
} from "lucide-react";
import InformationPage, {
  ArabicText,
} from "../components/layout/InformationPage";
import { about } from "../content/companyInformation";

const valueIcons = [ShieldCheck, Heart, RefreshCw, BadgeCheck, Handshake];

export default function AboutUsPage() {
  return (
    <InformationPage title="About Us">
      <section
        className="information-introduction"
        aria-labelledby="about-introduction"
      >
        <h2 id="about-introduction">
          <ArabicText text={about.heading} />
        </h2>
        {about.introduction.map((text) => (
          <p key={text}>
            <ArabicText text={text} />
          </p>
        ))}
      </section>
      <div className="information-purpose-grid">
        <section className="information-card" aria-labelledby="about-vision">
          <Eye className="information-icon" size={28} aria-hidden="true" />
          <h2 id="about-vision">رؤيتنا</h2>
          <p>{about.vision}</p>
        </section>
        <section className="information-card" aria-labelledby="about-mission">
          <Target className="information-icon" size={28} aria-hidden="true" />
          <h2 id="about-mission">رسالتنا</h2>
          <p>{about.mission}</p>
        </section>
      </div>
      <section className="information-section" aria-labelledby="about-values">
        <h2 id="about-values">قيمنا</h2>
        <ul className="information-values">
          {about.values.map((value, index) => {
            const Icon = valueIcons[index];
            return (
              <li className="information-card" key={value}>
                <Icon
                  className="information-icon"
                  size={24}
                  aria-hidden="true"
                />
                <p>{value}</p>
              </li>
            );
          })}
        </ul>
      </section>
      <section
        className="information-section"
        aria-labelledby="about-management"
      >
        <h2 id="about-management">الإدارة</h2>
        <dl className="information-management">
          {about.management.map((person) => (
            <div className="information-card" key={person.role}>
              <dt>{person.role}</dt>
              <dd>{person.name}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="information-slogan">
        <ArabicText text={about.slogan} />
      </p>
    </InformationPage>
  );
}
