import { ClipboardList, BadgeCheck, KeyRound } from "lucide-react";
import InformationPage, {
  ArabicText,
} from "../components/layout/InformationPage";
import { cancellationPolicy } from "../content/cancellationPolicy";

const icons = [ClipboardList, BadgeCheck, KeyRound];

export default function CancellationPolicyPage() {
  return (
    <InformationPage title="Cancellation Policy">
      <section
        className="information-introduction"
        aria-labelledby="cancellation-introduction"
      >
        <h2 id="cancellation-introduction">
          <ArabicText text={cancellationPolicy.heading} />
        </h2>
        <p>
          <ArabicText text={cancellationPolicy.introduction} />
        </p>
      </section>
      <div className="information-policy-sections">
        {cancellationPolicy.sections.map((section, index) => {
          const Icon = icons[index];
          const id = `cancellation-section-${index + 1}`;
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
              </div>
            </section>
          );
        })}
      </div>
    </InformationPage>
  );
}
