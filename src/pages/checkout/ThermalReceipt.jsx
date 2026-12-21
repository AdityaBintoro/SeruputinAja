import { useMemo } from 'react'
import { buildReceiptText, downloadReceiptTxt } from '../../utils/formatReceipt'

function ThermalReceipt({ order, options, showActions = true, onClose }) {
    const receiptText = useMemo(
        () => buildReceiptText(order, options),
        [order, options]
    )

    return (
        <div className="mx-auto w-full max-w-sm">
            <div
                id="printable-receipt"
                className="overflow-x-auto rounded-xl border border-[#39291f]/15 bg-white p-5 text-[#1a1410] shadow-sm print:rounded-none print:border-none print:bg-white print:p-0 print:text-black print:shadow-none"
            >
                <pre className="whitespace-pre font-mono text-[13px] leading-[1.45]">
                    {receiptText}
                </pre>
            </div>

            {showActions && (
                <div className="mt-4 flex flex-col gap-2 print:hidden">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="w-full rounded-md bg-tan px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
                    >
                        Cetak Struk (Thermal / PDF)
                    </button>
                    <button
                        type="button"
                        onClick={() => downloadReceiptTxt(order, options)}
                        className="w-full rounded-md border border-[#39291f]/25 bg-white px-4 py-2.5 text-sm font-medium text-[#39291f] transition hover:bg-[#e9dfd1]/50"
                    >
                        Download Struk (.TXT)
                    </button>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full rounded-md px-4 py-2 text-xs font-medium text-[#665547] hover:underline"
                        >
                            Tutup
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

export default ThermalReceipt