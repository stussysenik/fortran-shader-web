defmodule FortranShaderWeb.WaveRunner do
  @moduledoc """
  Calls the Fortran wave_generator binary and caches the result.
  The binary outputs JSON with wave mesh data for 5 simplification iterations.
  """
  use GenServer

  @binary_path Path.expand("fortran/_build/wave_generator", File.cwd!())

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, nil, name: __MODULE__)
  end

  @doc "Returns the cached wave data JSON string"
  def wave_data do
    GenServer.call(__MODULE__, :wave_data)
  end

  @impl true
  def init(_) do
    json = generate()
    {:ok, json}
  end

  @impl true
  def handle_call(:wave_data, _from, json) do
    {:reply, json, json}
  end

  defp generate do
    if File.exists?(@binary_path) do
      case System.cmd(@binary_path, [], stderr_to_stdout: true) do
        {output, 0} ->
          output

        {output, exit_code} ->
          ~s({"error": "Fortran binary exited with code #{exit_code}", "stderr": #{Jason.encode!(output)}})
      end
    else
      # Fallback: generate wave data in Elixir if Fortran binary not compiled
      generate_fallback()
    end
  end

  # Pure Elixir fallback wave generator
  # Mirrors the Fortran algorithm for when the binary isn't compiled
  defp generate_fallback do
    n_points = 300

    wave_specs = [
      %{
        name: "original",
        amplitude: 0.35,
        freq: 3.0,
        n_foam: 9,
        foam_amp: 0.08,
        foam_freq: 22.0,
        detail: 1.0,
        phase: :math.pi() * 0.4
      },
      %{
        name: "simplified",
        amplitude: 0.33,
        freq: 2.6,
        n_foam: 6,
        foam_amp: 0.05,
        foam_freq: 17.0,
        detail: 0.7,
        phase: :math.pi() * 0.42
      },
      %{
        name: "geometric",
        amplitude: 0.30,
        freq: 2.2,
        n_foam: 3,
        foam_amp: 0.025,
        foam_freq: 11.0,
        detail: 0.4,
        phase: :math.pi() * 0.44
      },
      %{
        name: "moma_tote",
        amplitude: 0.28,
        freq: 1.9,
        n_foam: 2,
        foam_amp: 0.012,
        foam_freq: 6.0,
        detail: 0.2,
        phase: :math.pi() * 0.46
      },
      %{
        name: "universal",
        amplitude: 0.26,
        freq: 1.6,
        n_foam: 0,
        foam_amp: 0.0,
        foam_freq: 0.0,
        detail: 0.05,
        phase: :math.pi() * 0.48
      }
    ]

    waves =
      Enum.map(wave_specs, fn spec ->
        dx = 1.0 / (n_points - 1)
        x = Enum.map(0..(n_points - 1), fn i -> i * dx end)

        points =
          Enum.map(x, fn t ->
            h1 = :math.sin(spec.freq * :math.pi() * t + spec.phase) * spec.detail

            h2 =
              0.3 * :math.sin(2.0 * spec.freq * :math.pi() * t + spec.phase * 1.3) * spec.detail

            h3 =
              0.15 * :math.sin(3.0 * spec.freq * :math.pi() * t + spec.phase * 1.7) * spec.detail

            env =
              cond do
                t < 0.08 -> 0.0
                t < 0.35 -> :math.pow((t - 0.08) / 0.27, 0.6)
                true -> :math.exp(-3.5 * (t - 0.35))
              end

            y_val = env * spec.amplitude * (h1 + h2 + h3)

            foam_val =
              if spec.n_foam > 0 and t > 0.12 and t < 0.6 and spec.detail > 0.05 do
                foam_env = min(env * 3.0, 1.0) * spec.detail

                foam_env * spec.foam_amp *
                  :math.sin(spec.foam_freq * :math.pi() * t + spec.phase * 2.1)
              else
                0.0
              end

            [Float.round(t, 4), Float.round(y_val, 5), Float.round(foam_val, 4)]
          end)

        %{"name" => spec.name, "points" => points}
      end)

    Jason.encode!(%{"waves" => waves})
  end
end
