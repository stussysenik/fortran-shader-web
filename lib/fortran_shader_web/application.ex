defmodule FortranShaderWeb.Application do
  # See https://hexdocs.pm/elixir/Application.html
  # for more information on OTP Applications
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    children = [
      FortranShaderWebWeb.Telemetry,
      {DNSCluster,
       query: Application.get_env(:fortran_shader_web, :dns_cluster_query) || :ignore},
      {Phoenix.PubSub, name: FortranShaderWeb.PubSub},
      FortranShaderWeb.WaveRunner,
      # Start a worker by calling: FortranShaderWeb.Worker.start_link(arg)
      # {FortranShaderWeb.Worker, arg},
      # Start to serve requests, typically the last entry
      FortranShaderWebWeb.Endpoint
    ]

    # See https://hexdocs.pm/elixir/Supervisor.html
    # for other strategies and supported options
    opts = [strategy: :one_for_one, name: FortranShaderWeb.Supervisor]
    Supervisor.start_link(children, opts)
  end

  # Tell Phoenix to update the endpoint configuration
  # whenever the application is updated.
  @impl true
  def config_change(changed, _new, removed) do
    FortranShaderWebWeb.Endpoint.config_change(changed, removed)
    :ok
  end
end
