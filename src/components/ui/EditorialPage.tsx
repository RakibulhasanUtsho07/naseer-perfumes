import type { ReactNode } from "react";

type EditorialPageProps = {
  eyebrow: string;
  title: ReactNode;
  description: string;
  children?: ReactNode;
};

export default function EditorialPage({
  eyebrow,
  title,
  description,
  children,
}: EditorialPageProps) {
  return (
    <main className="editorial-page">
      <div className="editorial-page__inner">
        <span className="editorial-page__eyebrow">{eyebrow}</span>
        <h1 className="editorial-page__title">{title}</h1>
        <p className="editorial-page__lede">{description}</p>
        {children ? <div className="editorial-page__body">{children}</div> : null}
      </div>
    </main>
  );
}
