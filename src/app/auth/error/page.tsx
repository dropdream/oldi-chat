import { Suspense } from 'react'

async function ErrorDetail({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams
  return (
    <p className="text-sm text-slate-600">
      {params?.error ? `Código de error: ${params.error}` : 'Ocurrió un error no especificado.'}
    </p>
  )
}

export default function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main className="aero-sky flex min-h-svh w-full items-center justify-center p-6">
      <div className="aero-glass w-full max-w-sm p-6">
        <h1 className="mb-2 text-lg font-semibold">Lo sentimos, algo salió mal.</h1>
        <Suspense>
          <ErrorDetail searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  )
}
