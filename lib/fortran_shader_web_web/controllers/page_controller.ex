defmodule FortranShaderWebWeb.PageController do
  use FortranShaderWebWeb, :controller

  def home(conn, _params) do
    render(conn, :home)
  end
end
