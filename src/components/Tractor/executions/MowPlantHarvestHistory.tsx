import type { MowPlantHarvestExecution } from "@/lib/Tractor/events/mow-plant-harvest";

type HistoryProps = {
  executions: MowPlantHarvestExecution[];
  incomplete: boolean;
};

export function MowPlantHarvestHistory({ executions, incomplete }: HistoryProps) {
  if (!executions.length && !incomplete) return null;
  return (
    <section className="mt-4 rounded-xl border border-pinto-gray-2 px-4 py-3">
      <h3 className="pinto-body">Mow, Plant and Harvest</h3>
      {incomplete && (
        <p role="status" className="pinto-sm text-pinto-gray-4">
          Some executions could not be verified. History may be incomplete.
        </p>
      )}
      {executions.length > 0 && (
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full text-left pinto-sm">
            <caption className="sr-only">Mow, Plant and Harvest execution history</caption>
            <thead className="text-pinto-gray-4">
              <tr>
                <th scope="col">Execution</th>
                <th scope="col">Block</th>
                <th scope="col" className="text-right">
                  Transaction
                </th>
              </tr>
            </thead>
            <tbody>
              {executions.map(({ blueprintHash, transactionHash, nonce, blockNumber }) => (
                <tr key={`${blueprintHash}-${nonce}-${transactionHash}`} className="border-t border-pinto-gray-2">
                  <td className="py-2" title={blueprintHash}>
                    {blueprintHash.slice(0, 8)}… #{nonce}
                  </td>
                  <td>{blockNumber.toLocaleString()}</td>
                  <td className="text-right">
                    <a
                      href={`https://basescan.org/tx/${transactionHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-pinto-green-4 underline"
                    >
                      {transactionHash.slice(0, 6)}…{transactionHash.slice(-4)}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
