import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import './App.css';

const typeColorMap = {
  OSINT: "#2f80ed",
  HUMINT: "#2bb673",
  IMINT: "#d64545",
  PREDICTED: "#e0a027",
  RECOVERED: "#8f58e8",
};

const fetchDashboardPayload = async (apiBaseUrl) => {
  const [dataResponse, summaryResponse] = await Promise.all([
    fetch(`${apiBaseUrl}/data`),
    fetch(`${apiBaseUrl}/summary`),
  ]);

  return {
    rows: await dataResponse.json(),
    summary: await summaryResponse.json(),
  };
};

function App() {
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [selectedType, setSelectedType] = useState("ALL");
  const [search, setSearch] = useState("");
  const [hoveredItem, setHoveredItem] = useState(null);
  const [pinnedItem, setPinnedItem] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [clusterMode, setClusterMode] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [demoTick, setDemoTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState("");

  const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || "http://127.0.0.1:5000";

  const loadDashboardData = useCallback(async () => {
    try {
      const { rows, summary: summaryPayload } = await fetchDashboardPayload(apiBaseUrl);

      setData(rows);
      setSummary(summaryPayload);
      setLastUpdated(new Date().toLocaleTimeString());
      setSelectedTypes((current) => {
        if (current.length > 0) {
          return current;
        }

        return [...new Set(rows.map((item) => item.type))];
      });
    } catch (error) {
      setData([]);
      setSummary(null);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      loadDashboardData();
    }, 5000);

    return () => clearInterval(intervalId);
  }, [loadDashboardData]);

  useEffect(() => {
    if (!demoMode) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      setDemoTick((current) => current + 1);
    }, 2200);

    return () => clearInterval(intervalId);
  }, [demoMode]);

  const mapData = useMemo(() => {
    if (!demoMode) {
      return data;
    }

    return data.map((item) => {
      const phase = demoTick / 3 + item.id * 0.75;
      const latOffset = Math.sin(phase) * 0.0012;
      const lonOffset = Math.cos(phase) * 0.0012;

      return {
        ...item,
        lat: Number((item.lat + latOffset).toFixed(5)),
        lon: Number((item.lon + lonOffset).toFixed(5)),
      };
    });
  }, [data, demoMode, demoTick]);

  const visibleTypes = useMemo(() => [...new Set(mapData.map((item) => item.type))], [mapData]);

  const filteredData = useMemo(() => {
    const loweredSearch = search.toLowerCase();

    return mapData.filter((item) => {
      const matchesType = selectedTypes.includes(item.type);
      const matchesDropdown = selectedType === "ALL" || item.type === selectedType;
      const matchesSearch =
        loweredSearch.length === 0 ||
        item.type.toLowerCase().includes(loweredSearch) ||
        item.info.toLowerCase().includes(loweredSearch) ||
        item.method.toLowerCase().includes(loweredSearch);

      return matchesType && matchesDropdown && matchesSearch;
    });
  }, [mapData, search, selectedType, selectedTypes]);

  const spotlightItem = pinnedItem || hoveredItem || filteredData[0] || null;

  const averageConfidence = useMemo(() => {
    if (!filteredData.length) {
      return 0;
    }

    const totalConfidence = filteredData.reduce((sum, item) => sum + (item.confidence || 0), 0);
    return Math.round((totalConfidence / filteredData.length) * 100);
  }, [filteredData]);

  const clusteredData = useMemo(() => {
    const grouped = filteredData.reduce((acc, item) => {
      const latKey = Math.round(item.lat * 100) / 100;
      const lonKey = Math.round(item.lon * 100) / 100;
      const key = `${latKey}:${lonKey}`;

      if (!acc[key]) {
        acc[key] = {
          key,
          lat: latKey,
          lon: lonKey,
          count: 0,
          types: {},
          samples: [],
        };
      }

      acc[key].count += 1;
      acc[key].types[item.type] = (acc[key].types[item.type] || 0) + 1;

      if (acc[key].samples.length < 3) {
        acc[key].samples.push(item.info);
      }

      return acc;
    }, {});

    return Object.values(grouped);
  }, [filteredData]);

  const toggleType = (type) => {
    setSelectedTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  };

  const resetFilters = () => {
    setSelectedTypes(visibleTypes);
    setSelectedType("ALL");
    setSearch("");
    setHoveredItem(null);
    setPinnedItem(null);
  };

  const toggleDemoMode = () => {
    setDemoMode((current) => {
      if (current) {
        setDemoTick(0);
      }

      return !current;
    });
  };

  const predictedCount = summary?.predicted ?? data.filter((item) => item.type === "PREDICTED").length;
  const todayLabel = new Date().toISOString().split("T")[0];

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setUploading(true);
    setUploadMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${apiBaseUrl}/upload`, {
        method: "POST",
        body: formData,
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Upload failed");
      }

      setUploadMessage(`${payload.message} (${payload.added} records)`);
      await loadDashboardData();
      event.target.value = "";
    } catch (error) {
      setUploadMessage(error.message);
    } finally {
      setUploading(false);
    }
  };

  const exportFilteredData = () => {
    const blob = new Blob([JSON.stringify(filteredData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const fileStamp = new Date().toISOString().replace(/[:.]/g, "-");

    anchor.href = url;
    anchor.download = `intel-filtered-${fileStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const simulateBrokenData = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/simulate-broken`, {
        method: "POST",
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Simulation failed");
      }

      setUploadMessage(payload.message || "Broken data simulated successfully.");
      await loadDashboardData();
    } catch (error) {
      setUploadMessage(error.message);
    }
  };

  return (
    <div className="app-root">
      <header className="top-header">
        <div className="top-header-kicker">LIVE OPERATIONS CENTER</div>
        <h1>Intelligence Fusion Dashboard</h1>
        <div className="top-header-stats">
          <span>Total: {summary?.total ?? data.length}</span>
          <span>Predicted: {predictedCount}</span>
          <span>Last Updated: {lastUpdated || "-"}</span>
          <span>Mode: {demoMode ? "Demo" : "Live"}</span>
        </div>
        <p className="top-header-flow">Upload intelligence -&gt; Visualize -&gt; Predict missing data -&gt; Analyze insights</p>
      </header>

      <div className="app-shell">
      <aside className="sidebar">
        <div className="hero-copy">
          <span className="eyebrow">Intel fusion dashboard</span>
          <h1>Cyber Intelligence Command Center</h1>
          <p>
            Live map, filterable signals, hover previews, and trend-based prediction from the
            backend API.
          </p>
          <p className="flow-line">
            Step 1: Upload Data -&gt; Step 2: View on Map -&gt; Step 3: Predicted points auto-generated
          </p>
          <div className="top-summary">
            <span>Total Points: {summary?.total ?? data.length}</span>
            <span>Predicted: {predictedCount}</span>
            <span>Date: {todayLabel}</span>
          </div>
        </div>

        <div className="metric-grid">
          <article className="metric-card">
            <span>Total</span>
            <strong>{summary?.total ?? data.length}</strong>
          </article>
          <article className="metric-card">
            <span>Visible</span>
            <strong>{filteredData.length}</strong>
          </article>
          <article className="metric-card">
            <span>Predicted</span>
            <strong>{summary?.predicted ?? data.filter((item) => item.type === "PREDICTED").length}</strong>
          </article>
          <article className="metric-card">
            <span>Confidence</span>
            <strong>{averageConfidence}%</strong>
          </article>
        </div>

        <div className="filter-panel">
          <label className="upload-field">
            <span>Upload Intelligence Data (JSON)</span>
            <input type="file" accept=".json,application/json" onChange={handleUpload} />
          </label>

          <div className={uploadMessage ? "upload-message" : "upload-message muted"}>
            {uploading ? "Uploading and refreshing map..." : uploadMessage || "No file uploaded yet."}
          </div>

          <label className="search-field">
            <span>Search</span>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Type, source, or method"
            />
          </label>

          <label className="search-field">
            <span>Filter by type</span>
            <select value={selectedType} onChange={(event) => setSelectedType(event.target.value)}>
              <option value="ALL">All</option>
              <option value="OSINT">OSINT</option>
              <option value="HUMINT">HUMINT</option>
              <option value="IMINT">IMINT</option>
              <option value="PREDICTED">Predicted</option>
            </select>
          </label>

          <div className="chip-row" aria-label="Type filters">
            {visibleTypes.map((type) => (
              <button
                key={type}
                type="button"
                className={selectedTypes.includes(type) ? "chip chip-active" : "chip"}
                onClick={() => toggleType(type)}
              >
                {type}
              </button>
            ))}
          </div>

          <button type="button" className="reset-button" onClick={resetFilters}>
            Reset filters
          </button>

          <div className="action-row">
            <button type="button" className="reset-button" onClick={simulateBrokenData}>
              Simulate Broken Data
            </button>
            <button type="button" className="reset-button" onClick={toggleDemoMode}>
              {demoMode ? "Stop demo movement" : "Start demo movement"}
            </button>
            <button type="button" className="reset-button" onClick={() => setClusterMode((prev) => !prev)}>
              {clusterMode ? "Disable clustering" : "Enable clustering"}
            </button>
            <button type="button" className="reset-button" onClick={exportFilteredData}>
              Export filtered JSON
            </button>
          </div>
        </div>

        <div className="preview-card">
          <div className="preview-header">
            <span className="eyebrow">Hover preview</span>
            <span className={spotlightItem ? "status-dot" : "status-dot muted"} />
          </div>

          {spotlightItem ? (
            <>
              <h2>{spotlightItem.type}</h2>
              <p>{spotlightItem.info}</p>
              <div className="preview-meta">
                <span>Method: {spotlightItem.method}</span>
                <span>Confidence: {Math.round((spotlightItem.confidence || 0) * 100)}%</span>
                <span>
                  {spotlightItem.lat}, {spotlightItem.lon}
                </span>
              </div>
            </>
          ) : (
            <p>No signals match the current filters.</p>
          )}
        </div>

        <div className="signals-list">
          <div className="signals-header">
            <h3>Signals</h3>
            <span>{filteredData.length} shown</span>
          </div>

          {filteredData.map((item) => (
            <button
              key={item.id}
              type="button"
              className={pinnedItem?.id === item.id ? "signal-row signal-row-active" : "signal-row"}
              onMouseEnter={() => setHoveredItem(item)}
              onMouseLeave={() => setHoveredItem(null)}
              onClick={() => setPinnedItem(item)}
            >
              <span className="signal-type">{item.type}</span>
              <span className="signal-info">{item.info}</span>
              <span className="signal-score">{Math.round((item.confidence || 0) * 100)}%</span>
            </button>
          ))}
        </div>
      </aside>

      <main className="map-panel">
        <div className="map-frame">
          <div className="mission-bar">
            Intelligence Dashboard | Total Points: {summary?.total ?? data.length} | Predicted: {predictedCount}
          </div>
          <div className="map-caption">
            <span>Live signal map</span>
            <strong>Total: {summary?.total ?? data.length} | Predicted: {predictedCount}</strong>
            {demoMode && <span className="demo-badge">Demo mode ON</span>}
          </div>

          <div className="map-legend">
            <h4>Legend</h4>
            <div className="legend-row"><span className="legend-dot blue" />OSINT</div>
            <div className="legend-row"><span className="legend-dot red" />HUMINT</div>
            <div className="legend-row"><span className="legend-dot green" />IMINT</div>
            <div className="legend-row"><span className="legend-dot gold" />PREDICTED</div>
            <div className="legend-row"><span className="legend-dot violet" />RECOVERED</div>
          </div>

          <MapContainer center={[28.61, 77.23]} zoom={10} className="map-view">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

            {clusterMode ? clusteredData.map((cluster) => {
              const radius = Math.min(22, 8 + cluster.count * 2);

              return (
                <CircleMarker
                  key={cluster.key}
                  center={[cluster.lat, cluster.lon]}
                  radius={radius}
                  pathOptions={{ color: "#7ab7ff", weight: 2, fillColor: "#2d68cc", fillOpacity: 0.42 }}
                >
                  <Popup className="intel-popup">
                    <div className="popup-type">CLUSTER</div>
                    <h3>{cluster.count} signals in this area</h3>
                    <p>Types: {Object.entries(cluster.types).map(([type, count]) => `${type} (${count})`).join(", ")}</p>
                    <p>Examples: {cluster.samples.join(" | ")}</p>
                    <small>
                      Lat: {cluster.lat}, Lon: {cluster.lon}
                    </small>
                  </Popup>
                </CircleMarker>
              );
            }) : filteredData.map((item) => {
            const color = typeColorMap[item.type] || "#2f80ed";

            return (
              <Fragment key={`marker-${item.id}`}>
                {item.type === "PREDICTED" && (
                  <CircleMarker
                    key={`${item.id}-aura`}
                    center={[item.lat, item.lon]}
                    radius={18}
                    className="predicted-aura"
                    pathOptions={{
                      color,
                      fillColor: color,
                      fillOpacity: 0.12,
                      weight: 1,
                    }}
                  />
                )}
                <CircleMarker
                  key={item.id}
                  center={[item.lat, item.lon]}
                  radius={10}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: 0.95,
                    weight: 2,
                  }}
                  eventHandlers={{
                    mouseover: () => setHoveredItem(item),
                    mouseout: () => setHoveredItem(null),
                    click: () => setPinnedItem(item),
                  }}
                >
                  <Popup className="intel-popup">
                    <div className="popup-type">{item.type}</div>
                    <h3>{item.info}</h3>
                    {item.type === "PREDICTED" && <span className="predicted-label">Estimated (Not Verified)</span>}
                    {item.image && <img src={item.image} alt="intel reference" className="popup-image" />}
                    <p>Method: {item.method}</p>
                    <p>Confidence: {Math.round((item.confidence || 0) * 100)}%</p>
                    <small>
                      Lat: {item.lat}, Lon: {item.lon}
                    </small>
                  </Popup>
                </CircleMarker>
              </Fragment>
            );
            })}
          </MapContainer>
        </div>
      </main>
      </div>
    </div>
  );
}

export default App;
