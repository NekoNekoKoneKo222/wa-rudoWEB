import React, { useState } from 'react';
import { Copy, Download, Play, Trash2, Upload, Wrench, X } from 'lucide-react';
import { exportCustomMapJson, importCustomMapJson } from '../game/customMaps';
import { CustomMapData } from '../game/types';

interface CustomMapsModalProps {
  maps: CustomMapData[];
  selectedCustomMapId: string | null;
  onUpdateMaps: (maps: CustomMapData[]) => void;
  onPlayCustomMap: (map: CustomMapData, sandbox: boolean) => void;
  onClose: () => void;
}

export const CustomMapsModal: React.FC<CustomMapsModalProps> = ({
  maps,
  selectedCustomMapId,
  onUpdateMaps,
  onPlayCustomMap,
  onClose,
}) => {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [exportedId, setExportedId] = useState<string | null>(null);

  const handleImport = () => {
    const res = importCustomMapJson(importText);
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error });
      return;
    }
    const next = [{ ...res.map, id: `cmap_${Date.now().toString(36)}` }, ...maps];
    onUpdateMaps(next);
    setImportText('');
    setFeedback({ ok: true, msg: `「${res.map.name}」をインポートしました。` });
  };

  const handleDuplicate = (map: CustomMapData) => {
    const copy: CustomMapData = {
      ...map,
      id: `cmap_${Date.now().toString(36)}`,
      name: `${map.name} (COPY)`.slice(0, 40),
      updatedAt: Date.now(),
    };
    onUpdateMaps([copy, ...maps]);
  };

  const handleRename = (id: string, name: string) => {
    onUpdateMaps(maps.map((m) => (m.id === id ? { ...m, name: name.slice(0, 40), updatedAt: Date.now() } : m)));
  };

  const handleDelete = (id: string) => {
    onUpdateMaps(maps.filter((m) => m.id !== id));
  };

  const handleExport = (map: CustomMapData) => {
    const json = exportCustomMapJson(map);
    setImportText(json);
    setExportedId(map.id);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    setFeedback({ ok: true, msg: 'JSONを下欄に表示・コピーしました。' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-900/95 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="text-xl font-black tracking-wide text-white">CUSTOM MAPS</h2>
            <p className="text-xs text-slate-400">サンドボックスで保存したマップの管理・JSON共有</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/10 p-2 hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {maps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
              保存済みのカスタムマップはありません。SANDBOXモードで作成したマップを保存するか、下のJSONからインポートできます。
            </div>
          ) : (
            <div className="space-y-2.5">
              {maps.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    selectedCustomMapId === m.id
                      ? 'border-sky-400/50 bg-sky-500/10'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) => handleRename(m.id, e.target.value)}
                      className="w-full max-w-xs rounded bg-transparent text-sm font-black text-white outline-none focus:bg-slate-800 focus:px-2"
                    />
                    <div className="text-[11px] text-slate-400">
                      作成者: {m.author} ・ 天体 {m.asteroids.length}個
                      {m.devices && m.devices.length > 0 ? ` ・ 設備 ${m.devices.length}基` : ''} ・ 半径 {m.boundsRadius}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPlayCustomMap(m, false)}
                      className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                    >
                      <Play className="h-3.5 w-3.5" />
                      対戦
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayCustomMap(m, true)}
                      className="flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/30"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      編集
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(m)}
                      className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                      title="複製"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport(m)}
                      className={`rounded-lg p-1.5 ${
                        exportedId === m.id ? 'bg-emerald-500/30 text-emerald-200' : 'bg-white/10 hover:bg-white/20'
                      }`}
                      title="JSONエクスポート"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30"
                      title="削除"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">JSON インポート / エクスポート</span>
              <button
                type="button"
                onClick={handleImport}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Upload className="h-3.5 w-3.5" />
                検証してインポート
              </button>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={4}
              placeholder='{"id": "...", "name": "...", "asteroids": [...], "devices": [...]}'
              className="w-full rounded-xl bg-slate-900 p-2.5 font-mono text-[11px] text-slate-200 outline-none ring-1 ring-white/10 focus:ring-sky-400"
            />
            {feedback && (
              <div className={`text-xs font-bold ${feedback.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                {feedback.msg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
