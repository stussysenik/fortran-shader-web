defmodule FortranShaderWebWeb.Layouts do
  @moduledoc false
  use FortranShaderWebWeb, :html

  embed_templates "layouts/*"

  attr :flash, :map, required: true
  attr :current_scope, :map, default: nil
  slot :inner_block, required: true

  def app(assigns) do
    ~H"""
    <header class="site-header">
      <div class="header-inner">
        <a href="/" class="logo-link">
          <span class="logo-icon">&#x1F30A;</span>
          <span class="logo-text">Wave Shader</span>
        </a>
        <nav class="header-nav">
          <a href="/wave" class="nav-link">Wave Progression</a>
          <a href="https://github.com" class="nav-link">Source</a>
        </nav>
      </div>
    </header>

    <main>
      {render_slot(@inner_block)}
    </main>

    <.flash_group flash={@flash} />
    """
  end

  attr :flash, :map, required: true
  attr :id, :string, default: "flash-group"

  def flash_group(assigns) do
    ~H"""
    <div id={@id} aria-live="polite" class="flash-group">
      <.flash kind={:info} flash={@flash} />
      <.flash kind={:error} flash={@flash} />
      <.flash
        id="client-error"
        kind={:error}
        title="Connection lost"
        phx-disconnected={show(".phx-client-error #client-error") |> JS.remove_attribute("hidden")}
        phx-connected={hide("#client-error") |> JS.set_attribute({"hidden", ""})}
        hidden
      >
        Reconnecting...
      </.flash>
      <.flash
        id="server-error"
        kind={:error}
        title="Server error"
        phx-disconnected={show(".phx-server-error #server-error") |> JS.remove_attribute("hidden")}
        phx-connected={hide("#server-error") |> JS.set_attribute({"hidden", ""})}
        hidden
      >
        Reconnecting...
      </.flash>
    </div>
    """
  end
end
