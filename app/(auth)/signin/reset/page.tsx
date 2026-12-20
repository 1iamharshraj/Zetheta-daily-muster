import { ResetForm } from './ResetForm';

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="auth-wrap">
      <ResetForm token={t || ''} />
    </div>
  );
}
