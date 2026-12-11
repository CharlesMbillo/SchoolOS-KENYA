import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Building2,
  ClipboardList,
  ShieldCheck,
} from 'lucide-react';
import {
  ApiClientError,
  apiFetch,
  formatKes,
  formatUtcTime,
} from '../api/client';
import type {
  AuthSession,
  FixedAsset,
  InventoryItem,
  PurchaseRequisition,
} from '../types';

interface ProcurementStoresViewProps {
  session: AuthSession;
  scrollSection?: { id: string; seq: number } | null;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface ProcurementOverviewPayload {
  inventoryItems: InventoryItem[];
  requisitions: PurchaseRequisition[];
  fixedAssets: FixedAsset[];
}

export function ProcurementStoresView({
  session,
  scrollSection,
  onNotify,
}: ProcurementStoresViewProps) {
  const [data, setData] = useState<ProcurementOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [category, setCategory] = useState('ACADEMIC');
  const [estimatedAmountKes, setEstimatedAmountKes] = useState('42500.00');
  const [justification, setJustification] = useState('');

  // Fixed Asset registration form
  const [assetTag, setAssetTag] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('ICT Equipment');
  const [assetLocation, setAssetLocation] = useState('Computer Lab');
  const [assetCost, setAssetCost] = useState('85000.00');
  const [assetCondition, setAssetCondition] = useState<FixedAsset['condition']>('GOOD');

  async function loadProcurement() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ProcurementOverviewPayload>('/api/v1/procurement/overview');
      setData(res);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Failed to load procurement & stores ledger.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProcurement();
  }, [session.user.id, session.tenant.id]);

  useEffect(() => {
    if (!scrollSection || loading) return;
    document
      .getElementById(scrollSection.id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scrollSection, loading]);

  async function handleCreateRequisition(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<PurchaseRequisition>('/api/v1/procurement/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          title,
          vendorName,
          category,
          estimatedAmountKes,
          justification,
        }),
      });
      setTitle('');
      setVendorName('');
      setJustification('');
      onNotify(`Purchase requisition ${created.poNumber} submitted for independent approval.`);
      await loadProcurement();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to create purchase requisition.';
      onNotify(msg, 'error');
    }
  }

  async function handleDecideRequisition(
    id: string,
    decision: 'APPROVED' | 'REJECTED'
  ) {
    try {
      const updated = await apiFetch<PurchaseRequisition>(
        `/api/v1/procurement/requisitions/${id}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            decisionNote: `${decision} after verifying budget votehead & store stock levels.`,
          }),
        }
      );
      onNotify(`Requisition ${updated.poNumber} ${decision.toLowerCase()}.`);
      await loadProcurement();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Decision blocked.';
      onNotify(msg, 'error');
    }
  }

  async function handleStockAdjust(itemId: string, delta: number, reason: string) {
    try {
      const updated = await apiFetch<InventoryItem>(
        `/api/v1/procurement/inventory/${itemId}/adjust`,
        {
          method: 'POST',
          body: JSON.stringify({ delta, reason }),
        }
      );
      onNotify(`Updated ${updated.sku} stock on hand to ${updated.quantityOnHand} ${updated.unit}.`);
      await loadProcurement();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Stock update denied.';
      onNotify(msg, 'error');
    }
  }

  async function handleRegisterAsset(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<FixedAsset>('/api/v1/procurement/fixed-assets', {
        method: 'POST',
        body: JSON.stringify({
          assetTag,
          name: assetName,
          category: assetCategory,
          location: assetLocation,
          acquisitionDate: new Date().toISOString().slice(0, 10),
          purchaseCostKes: assetCost,
          netBookValueKes: assetCost,
          condition: assetCondition,
        }),
      });
      setAssetTag('');
      setAssetName('');
      onNotify(`Registered fixed asset ${created.assetTag} — ${created.name}.`);
      await loadProcurement();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Asset registration denied.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-xs font-mono text-red-700">
        {errorMsg ||
          'Procurement & Stores access is restricted to Bursar, School Admin, Finance Approver, Principal, or Auditor.'}
      </div>
    );
  }

  const lowStockCount = data.inventoryItems.filter(
    (i) => i.quantityOnHand <= i.reorderLevel
  ).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Maker-Checker Procurement, Stores &amp; Fixed Assets (SEC-005):
            </span>{' '}
            Purchase requisitions require independent Finance Approver or Principal sign-off; preparers cannot approve their own purchase orders.
          </div>
        </div>
        <div className="text-xs font-mono text-slate-500">
          {data.inventoryItems.length} SKUs · {lowStockCount} Low-Stock Alert(s) ·{' '}
          {data.fixedAssets.length} Fixed Asset(s)
        </div>
      </div>

      {/* Purchase Requisitions + New PO Form */}
      <div id="proc-requisitions" className="grid grid-cols-1 xl:grid-cols-3 gap-6 scroll-mt-4">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Purchase Requisitions &amp; Vendor Commitments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Trying to approve your own requisition triggers a server-side 403 APPROVAL_REQUIRED block.
              </p>
            </div>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {data.requisitions.map((po) => (
              <div key={po.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-slate-500">
                      {po.poNumber} · {po.category} · {po.vendorName}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {po.title}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-semibold text-slate-900">
                      {formatKes(po.estimatedAmountKes)}
                    </div>
                    <div
                      className={
                        po.status === 'APPROVED'
                          ? 'text-emerald-700 font-semibold'
                          : po.status === 'REJECTED'
                            ? 'text-red-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                      }
                    >
                      {po.status}
                    </div>
                  </div>
                </div>
                <div className="text-slate-600">{po.justification}</div>
                <div className="text-slate-500">
                  Requested by {po.requesterName} · {formatUtcTime(po.requestedAt)}
                  {po.approverName ? ` · Decided by ${po.approverName}` : ''}
                </div>
                {po.status === 'PENDING_APPROVAL' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => handleDecideRequisition(po.id, 'APPROVED')}
                      className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                    >
                      Approve PO
                    </button>
                    <button
                      onClick={() => handleDecideRequisition(po.id, 'REJECTED')}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Raise Purchase Requisition
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Requires Bursar or School Admin role; routed for independent approval.
            </p>
          </div>
          <form onSubmit={handleCreateRequisition} className="space-y-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Requisition title (e.g. Science Lab Reagents)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Pre-vetted vendor name"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="ACADEMIC">ACADEMIC</option>
                <option value="CATERING">CATERING</option>
                <option value="LAB_SCIENCE">LAB_SCIENCE</option>
                <option value="TRANSPORT">TRANSPORT</option>
                <option value="FACILITIES">FACILITIES</option>
              </select>
              <input
                type="text"
                required
                value={estimatedAmountKes}
                onChange={(e) => setEstimatedAmountKes(e.target.value)}
                placeholder="Amount (KES)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <textarea
              required
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Operational need & votehead justification..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              Submit Requisition
            </button>
          </form>
        </section>
      </div>

      {/* Stores & Inventory Stock Ledger */}
      <section id="proc-inventory" className="bg-white border border-slate-200 rounded-lg overflow-hidden scroll-mt-4">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Central Stores &amp; Inventory Stock Ledger
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every stock issue or receipt posts an immutable audit entry with actor and reason.
            </p>
          </div>
          <Boxes className="w-4 h-4 text-slate-400" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">SKU &amp; Item</th>
                <th className="py-2.5 px-4">Store Location</th>
                <th className="py-2.5 px-4 text-right">Unit Cost</th>
                <th className="py-2.5 px-4 text-right">On Hand</th>
                <th className="py-2.5 px-4">Threshold</th>
                <th className="py-2.5 px-4">Stock Movement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.inventoryItems.map((item) => {
                const isLow = item.quantityOnHand <= item.reorderLevel;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{item.name}</div>
                      <div className="font-mono text-slate-500">
                        {item.sku} · {item.category}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.storeLocation}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatKes(item.unitCostKes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {item.quantityOnHand} {item.unit}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          REORDER (&le; {item.reorderLevel})
                        </span>
                      ) : (
                        <span className="text-emerald-700">
                          OK (min {item.reorderLevel})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            handleStockAdjust(item.id, -1, 'Issued to department store requisition')
                          }
                          className="px-2 py-1 text-[11px] font-mono border border-slate-300 rounded hover:bg-slate-50"
                        >
                          Issue -1
                        </button>
                        <button
                          onClick={() =>
                            handleStockAdjust(item.id, 5, 'Verified goods-received note (GRN)')
                          }
                          className="px-2 py-1 text-[11px] font-mono border border-slate-300 rounded hover:bg-slate-50"
                        >
                          Receive +5
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Fixed Assets Register */}
      <div id="proc-assets" className="grid grid-cols-1 xl:grid-cols-3 gap-6 scroll-mt-4">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Institutional Fixed Assets Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Capital assets tracked by asset tag, location, net book value, and physical condition.
              </p>
            </div>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Asset Tag &amp; Item</th>
                  <th className="py-2.5 px-4">Category &amp; Location</th>
                  <th className="py-2.5 px-4">Acquired</th>
                  <th className="py-2.5 px-4 text-right">Purchase Cost</th>
                  <th className="py-2.5 px-4 text-right">Net Book Value</th>
                  <th className="py-2.5 px-4">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.fixedAssets.map((fa) => (
                  <tr key={fa.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{fa.name}</div>
                      <div className="font-mono text-slate-500">{fa.assetTag}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700">{fa.category}</div>
                      <div className="text-slate-500">{fa.location}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{fa.acquisitionDate}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatKes(fa.purchaseCostKes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatKes(fa.netBookValueKes)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold">
                      <span
                        className={
                          fa.condition === 'NEEDS_SERVICE'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {fa.condition} · {fa.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Register Fixed Asset</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tag newly capitalized school equipment with audited asset ownership.
            </p>
          </div>
          <form onSubmit={handleRegisterAsset} className="space-y-3">
            <input
              type="text"
              required
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              placeholder="Asset Tag (e.g. ARA-FA-004)"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="Asset Name (e.g. SMART Board Projector)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={assetCategory}
                onChange={(e) => setAssetCategory(e.target.value)}
                placeholder="Category"
                className="px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <input
                type="text"
                required
                value={assetLocation}
                onChange={(e) => setAssetLocation(e.target.value)}
                placeholder="Location"
                className="px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={assetCost}
                onChange={(e) => setAssetCost(e.target.value)}
                placeholder="Purchase Cost KES"
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
              <select
                value={assetCondition}
                onChange={(e) => setAssetCondition(e.target.value as FixedAsset['condition'])}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="EXCELLENT">EXCELLENT</option>
                <option value="GOOD">GOOD</option>
                <option value="NEEDS_SERVICE">NEEDS_SERVICE</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              Register Fixed Asset
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
