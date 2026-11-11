import {
  ShieldCheck,
  CalendarDays,
  Wrench,
  ShieldAlert,
  ClipboardList,
  Handshake,
} from "lucide-react";
import InformationPage, {
  ArabicText,
} from "../components/layout/InformationPage";
import { warranty } from "../content/companyInformation";

const icons = [
  ShieldCheck,
  CalendarDays,
  Wrench,
  ShieldAlert,
  ClipboardList,
  Handshake,
];

export default function WarrantyMaintenancePage() {
  return (
    <InformationPage title="Warranty & Maintenance">
      <section
        className="information-introduction"
        aria-labelledby="warranty-introduction"
      >
        <h2 id="warranty-introduction">
          <ArabicText text={warranty.heading} />
        </h2>
        <p>
          <ArabicText text={warranty.introduction} />
        </p>
      </section>
      <div className="information-policy-sections">
        {warranty.sections.map((section, index) => {
          const Icon = icons[index];
          const id = `warranty-section-${index + 1}`;
          return (
            <section
              className="information-card information-policy"
              aria-labelledby={id}
              key={section.title}
            >
              <div className="information-policy-number" aria-hidden="true">
                <Icon size={24} />
                <span>{String(index + 1).padStart(2, "0")}</span>
              </div>
              <div>
                <h2 id={id}>{section.title}</h2>
                <p>
                  <ArabicText text={section.text} />
                </p>
                {section.exclusions && (
                  <ul className="information-exclusions">
                    {section.exclusions.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p className="information-slogan">
        <ArabicText text={warranty.slogan} />
      </p>
    </InformationPage>
  );
}
