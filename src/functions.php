<?php
require_once "Compiler.php";
require_once "Checks/Tables.php";
require_once "Checks/StoredProcedures.php";
require_once "Checks/PrimaryKey.php";
require_once "Checks/CheckEncodings.php";


require_once "Commandline/DumpDS.php";
require_once "Commandline/Install.php";
require_once "Commandline/InstallDSX.php";
require_once "Commandline/InstallMain.php";
require_once "Commandline/InstallPrivacy.php";
require_once "Commandline/InstallDocsystem.php";

require_once "Pug/DSFormatter.php";

require_once "Routes/DS.php";
require_once "Routes/DS/Read.php";
require_once "Routes/DS/Direct.php";
require_once "Routes/DS/Cached.php";

require_once "Middlewares/CSS.php";
require_once "Middlewares/DirectJS.php";
require_once "Routes/CSS.php";
require_once "Routes/Export.php";
require_once "Routes/Import.php";
require_once "Routes/JsLoader.php";
require_once "Routes/DSUpdate.php";
require_once "Routes/DSProcedure.php";
require_once "Routes/DSFulltext.php";
require_once "Routes/RegisterClient.php";
require_once "Routes/Breadcrumb.php";


require_once "Routes/File.php";
require_once "Routes/Files.php";
require_once "Routes/XTypes.php";
// require_once "Routes/import/Fileimport.php";

require_once "Commandline/SystemChecks/DSColumnCheck.php";
