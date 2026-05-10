defmodule FortranShaderWebWeb.WaveLive do
  use FortranShaderWebWeb, :live_view

  @impl true
  def mount(_params, _session, socket) do
    {:ok, socket}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <Layouts.app flash={@flash}>
      <div class="wave-progression-page">
        <header class="wave-header">
          <h1 class="wave-title">The Great Wave · Progression</h1>
          <p class="wave-subtitle">
            From Hokusai to universal symbol — computed in Fortran, interpolated in MoonBit, rendered in ReScript
          </p>
        </header>

        <div class="wave-canvas-container">
          <canvas id="wave-canvas" class="wave-canvas"></canvas>
          <div id="wave-error" class="wave-error hidden"></div>
        </div>

        <div class="wave-controls">
          <div class="iteration-labels">
            <button
              :for={
                {name, idx} <-
                  Enum.with_index([
                    "Hokusai Original",
                    "Simplified",
                    "Geometric",
                    "MoMA Tote Bag",
                    "Universal Symbol"
                  ])
              }
              id={"iter-btn-#{idx}"}
              class="iter-btn"
            >
              <span class="iter-dot" style={"background-color: #{iter_color(idx)}"}></span>
              <span class="iter-name">{name}</span>
            </button>
          </div>

          <div class="slider-group">
            <button id="play-btn" class="play-btn">⏸ Pause</button>
            <div class="slider-wrapper">
              <input
                type="range"
                id="progress-slider"
                class="progress-slider"
                min="0"
                max="100"
                value="0"
              />
              <div class="slider-ticks">
                <span :for={i <- 0..4} class="tick" style={"left: #{i * 25}%"}></span>
              </div>
            </div>
            <span id="progress-label" class="progress-label">Hokusai Original — 0%</span>
          </div>
        </div>

        <div class="wave-info">
          <h2 class="info-heading">The Progression</h2>
          <div class="info-grid">
            <div
              :for={
                {name, desc, year} <- [
                  {"Hokusai Original",
                   "Full detail with foam, boats, and Mount Fuji — the iconic 1831 woodblock print",
                   ""},
                  {"Simplified", "Reduced harmonics, fewer foam peaks — poster/screenprint era", ""},
                  {"Geometric", "Harder edges, minimal detail — graphic design abstraction", ""},
                  {"MoMA Tote Bag", "Smooth iconic curve — the universal merchandised wave", ""},
                  {"Universal Symbol", "Pure abstract arc — instantly recognizable emoji-wave", ""}
                ]
              }
              class="info-card"
            >
              <h3>{name}</h3>
              <p>{desc}</p>
            </div>
          </div>
        </div>
      </div>
    </Layouts.app>
    """
  end

  defp iter_color(0), do: "#1a3a5c"
  defp iter_color(1), do: "#2a5a7c"
  defp iter_color(2), do: "#3a7a9c"
  defp iter_color(3), do: "#4a9abc"
  defp iter_color(4), do: "#5abae0"
end
