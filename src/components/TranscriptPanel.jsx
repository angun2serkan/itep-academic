import { useState } from 'react';

export default function TranscriptPanel({ text, onDownload }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="transcript-panel">
      <div className="transcript-header">
        <h3>Transcript</h3>
        <div className="transcript-actions">
          <button className="btn ghost small" onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button className="btn ghost small" onClick={onDownload}>
            Download .txt
          </button>
        </div>
      </div>
      <div className="transcript-body" lang="en" translate="no">
        {text ? <p>{text}</p> : <p className="placeholder">(empty)</p>}
      </div>
    </div>
  );
}
