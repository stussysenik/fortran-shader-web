defmodule FortranShaderWebWeb.Router do
  use FortranShaderWebWeb, :router

  pipeline :browser do
    plug :accepts, ["html"]
    plug :fetch_session
    plug :fetch_live_flash
    plug :put_root_layout, html: {FortranShaderWebWeb.Layouts, :root}
    plug :protect_from_forgery
    plug :put_secure_browser_headers
  end

  pipeline :api do
    plug :accepts, ["json"]
  end

  scope "/", FortranShaderWebWeb do
    pipe_through :browser

    get "/", PageController, :home
    live "/wave", WaveLive, :index
  end

  scope "/api", FortranShaderWebWeb do
    pipe_through :api
    get "/wave_data", WaveController, :wave_data
  end
end
