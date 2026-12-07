import GrpcServer from "@shared/grpc-server";
import * as healthProto from '../../contracts/proto/common/health';
import * as engineProto from '../../contracts/proto/engine';
import EngineHandler from "./handlers/engine.handler";
import HealthHandler from "./handlers/health.handler";

export class GrpcService extends GrpcServer {
    constructor(
        port: number,
        engineHandler: EngineHandler,
        healthHandler: HealthHandler,
    ) {
        super({port});

        this.register(engineProto.EngineService, {
            battleChannel: engineHandler.battleChannel.bind(engineHandler),
        });

        this.register(healthProto.HealthService, {
            check: healthHandler.check.bind(healthHandler),
            status: healthHandler.status.bind(healthHandler),
            livez: healthHandler.livez.bind(healthHandler),
            readyz: healthHandler.readyz.bind(healthHandler),
        });
    }
}

export default GrpcService;
