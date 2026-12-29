# composer 13's bridge script

`exp7-bridge.py` is the script that linked the platform's own composer to the drafts folder on a computer. The platform had it,
word for word, in its `composer-bridge` block until 1.8.222. The composer is an MCP app now (`exp7-composer-mcp`) and does not
use it. It is kept only because the `uecomposer` and `uebridge` tests hold the Unreal editor's plugin (`ue/Plugins/Exp7Composer`)
against it: the plugin serves the same bridge. If the plugin goes, this folder goes with it.
