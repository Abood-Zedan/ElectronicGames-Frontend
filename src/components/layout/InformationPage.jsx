import { useEffect } from "react";
import { Link } from "react-router";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import "../../styles/information-pages.css";

export function ArabicText({ text }) {
  return text
    .split(/(Electronic Games|PlayStation|Xbox|PC|2020)/g)
    .map((part, index) =>
      /^(Electronic Games|PlayStation|Xbox|PC|2020)$/.test(part) ? (
        <bdi dir="ltr" key={index}>
          {part}
        </bdi>
      ) : (
        part
      ),
    );
}

export default function InformationPage({ title, children }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | ElectronicGames`;
    return () => {
      document.title = previous;
    };
  }, [title]);
  return (
    <div className="container information-page">
      <header className="information-heading" lang="en" dir="ltr">
        <Link className="information-back" to="/">
          <ArrowLeft size={16} aria-hidden="true" /> Back to home
        </Link>
        <span className="information-brand">ElectronicGames</span>
        <h1>{title}</h1>
        <Gamepad2 className="information-heading-icon" aria-hidden="true" />
      </header>
      <article className="information-content" lang="ar" dir="rtl">
        {children}
      </article>
    </div>
  );
}
