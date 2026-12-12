import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CodeBlockProps {
  code: string;
  label?: string;
  lang?: string;
}

export function CodeBlock({ code, label, lang }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-[10px] bg-[#0a0f1a] hairline overflow-hidden">
      {(label || lang) && (
        <div className="px-4 py-2.5 border-b border-[rgba(226,234,248,0.09)] bg-[#0d1320] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {label && (
              <span className="text-[13px] font-mono text-[#9fb0c9] truncate">{label}</span>
            )}
            {lang && <span className="text-[13px] font-mono text-[#7d8fa8]">{lang}</span>}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#44b883]" strokeWidth={1.5} />
                <span className="text-[#44b883]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" strokeWidth={1.5} />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}
      <pre className="p-4 text-[13px] font-mono text-[#d8e1f0] overflow-x-auto leading-[1.65]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
