defmodule FortranShaderWebWeb.WaveController do
  use FortranShaderWebWeb, :controller

  def wave_data(conn, _params) do
    json_str = FortranShaderWeb.WaveRunner.wave_data()
    json(conn, Jason.decode!(json_str))
  end
end
