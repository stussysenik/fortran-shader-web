defmodule FortranShaderWebWeb.PageControllerTest do
  use FortranShaderWebWeb.ConnCase

  test "GET /", %{conn: conn} do
    conn = get(conn, ~p"/")
    assert html_response(conn, 200) =~ "Fortran Shader Web"
  end
end
